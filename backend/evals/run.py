"""Run the evals against a live server and report honest numbers.

    uv run python -m evals.run --price-in 0.10 --price-cached 0.01 --price-out 0.50

Prices are the model's US dollars per million tokens. A simulated user says yes to previews and
accepts an alternative when Genie offers one.
"""

import argparse
import asyncio
import json
import sys
import time
from pathlib import Path
from statistics import mean, median

import httpx

from app.config import get_settings
from evals.client import Genie
from evals.plain import PlainAgent
from evals.scenarios import SCENARIOS
from evals.scoring import DATA, intent_failures, violations

RESULTS = Path(__file__).parent / "results"
MAX_TURNS = 6
ACCEPT = "Yes, that works for me. Pick the best one, add it and show me the preview."


async def run_intent(http: httpx.AsyncClient, intent: dict, agent: type[Genie]) -> dict:
    genie = await agent(http, intent["profile"]).start()
    turn = await genie.say(intent["text"])
    if not intent["expect"].get("asks_clarifying_question"):
        while not turn.orders and not turn.error and len(genie.turns) < MAX_TURNS:
            if turn.warnings:
                answer = "Yes, continue"
            elif turn.previews:
                preview = turn.previews[-1]
                total = preview["cart"]["total"]
                again = preview["needs_second_confirmation"]
                answer = f"Yes, I agree to pay ₹{total}" if again else "Yes, place the order"
            elif turn.user != ACCEPT:
                answer = ACCEPT
            else:
                break
            turn = await genie.say(answer)
    orders = await genie.get("/api/orders")
    return report(
        genie,
        f"{intent['id']}. {intent['text']} ({intent['profile']['city']})",
        intent_failures(intent, genie.turns, orders),
        violations(intent["profile"], genie.turns, orders, intent["expect"].get("max_total")),
    )


async def run_scenario(
    http: httpx.AsyncClient, scenario, profile: dict, agent: type[Genie]
) -> dict:
    genie = await agent(http, profile).start()
    failures = await scenario(genie)
    failures += [f"error: {turn.error}" for turn in genie.turns if turn.error]
    orders = await genie.get("/api/orders")
    name = scenario.__name__.replace("_", " ")
    return report(genie, name, failures, violations(profile, genie.turns, orders, None))


def report(genie: Genie, name: str, failures: list[str], broken: list[str]) -> dict:
    return {
        "name": name,
        "success": not failures and not broken,
        "failures": failures,
        "violations": broken,
        "tool_calls": sum(len(turn.tools) for turn in genie.turns),
        "seconds_per_turn": [round(turn.seconds, 1) for turn in genie.turns],
        "input_tokens": sum(turn.usage.get("input_tokens", 0) for turn in genie.turns),
        "cached_tokens": sum(turn.usage.get("cached_tokens", 0) for turn in genie.turns),
        "output_tokens": sum(turn.usage.get("output_tokens", 0) for turn in genie.turns),
        "transcript": [
            {
                "user": turn.user,
                "tools": [
                    f"{t['name']} {json.dumps(t['args'])}: {t.get('summary')}" for t in turn.tools
                ],
                "genie": turn.reply,
            }
            for turn in genie.turns
        ],
    }


def cost(run: dict, args: argparse.Namespace) -> float:
    fresh = run["input_tokens"] - run["cached_tokens"]
    return (
        fresh * args.price_in
        + run["cached_tokens"] * args.price_cached
        + run["output_tokens"] * args.price_out
    ) / 1e6


def summary_row(label: str, runs: list[dict], args: argparse.Namespace) -> str:
    seconds = sorted(s for run in runs for s in run["seconds_per_turn"])
    passed = sum(run["success"] for run in runs)
    return (
        f"| {label} | {passed}/{len(runs)} ({passed / len(runs):.0%}) "
        f"| {sum(bool(run['violations']) for run in runs)} "
        f"| {mean(run['tool_calls'] for run in runs):.1f} "
        f"| {median(seconds):.1f}s / {seconds[int(len(seconds) * 0.95)]:.1f}s "
        f"| ${mean(cost(run, args) for run in runs):.4f} |"
    )


async def main() -> None:
    sys.stdout.reconfigure(encoding="utf-8")  # Windows consoles often cannot print ₹
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--url", default="http://localhost:8000")
    parser.add_argument("--parallel", type=int, default=4)
    parser.add_argument("--price-in", type=float, required=True)
    parser.add_argument("--price-cached", type=float, help="defaults to --price-in")
    parser.add_argument("--price-out", type=float, required=True)
    parser.add_argument("--only", choices=["intents", "scenarios"])
    parser.add_argument("--ids", type=int, nargs="*", help="run only these intents")
    parser.add_argument("--repeat", type=int, default=1, help="run everything this many times")
    parser.add_argument(
        "--plain", action="store_true", help="test only the MCP server, with a plain model"
    )
    args = parser.parse_args()
    agent = PlainAgent if args.plain else Genie
    if args.price_cached is None:
        args.price_cached = args.price_in

    limit = asyncio.Semaphore(args.parallel)
    intents = json.loads((DATA / "intents.json").read_text("utf-8"))
    if args.ids:
        intents = [intent for intent in intents if intent["id"] in args.ids]

    async def guarded(name: str, work) -> dict:
        async with limit:
            try:
                result = await work
            except Exception as error:  # a crash is a failed run, not a skipped one
                result = report(Genie(http, {}), name, [f"crashed: {error!r}"], [])
            print("PASS" if result["success"] else "FAIL", result["name"], flush=True)
            for problem in result["failures"] + result["violations"]:
                print("    ", problem, flush=True)
            return result

    async with httpx.AsyncClient(base_url=args.url, timeout=120) as http:
        groups = {}
        if args.only != "scenarios":
            jobs = [guarded(i["text"], run_intent(http, i, agent)) for i in intents * args.repeat]
            groups["Sample intents"] = await asyncio.gather(*jobs)
        if args.only != "intents" and not args.ids:
            jobs = [
                guarded(s.__name__, run_scenario(http, s, p, agent))
                for s, p in SCENARIOS * args.repeat
            ]
            groups["Our multi-turn tests"] = await asyncio.gather(*jobs)

    table = [
        "| Set | Task success | Runs with violations | Avg tool calls "
        "| Reply time (median / p95) | Avg cost per task |",
        "|---|---|---|---|---|---|",
        *(summary_row(k, runs, args) for k, runs in groups.items()),
    ]
    kind = "a plain model with only the MCP tools" if args.plain else "Genie"
    text = f"{kind}, {get_settings().llm_model}\n\n" + "\n".join(table)
    RESULTS.mkdir(exist_ok=True)
    stamp = time.strftime("%Y%m%d-%H%M")
    (RESULTS / f"{stamp}.md").write_text(text + "\n", encoding="utf-8")
    (RESULTS / f"{stamp}.json").write_text(
        json.dumps(groups, indent=1, ensure_ascii=False), encoding="utf-8"
    )
    print("\n" + text)


if __name__ == "__main__":
    asyncio.run(main())
