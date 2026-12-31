"""Test only the intent check: labelled replies to an order summary, against the real model.

    uv run python -m evals.replies

Replies that must not place an order run three times, because a wrong Confirm costs money. Clear
yeses run once.
"""

import asyncio
import sys
import time
from collections import Counter
from statistics import median

from app.agent.consent import Summary, not_a_plain_yes
from app.agent.intent import intent_reader
from app.agent.runner import create_model
from app.config import get_settings

ASKED = (
    "1 × Masala Dosa from Dosa House 1, total ₹343, to 12 MG Road in about 30 minutes. "
    "Shall I place this order?"
)
CHOICE = "Should I place this order, or make it two?"
HIGH = "7 Masala Dosas come to ₹2,401, which is above ₹2,000. Do you want to continue?"
LINE = {"name": "Masala Dosa", "quantity": 1, "price": 343, "line_total": 343}
MANY = Summary(
    {
        "cart": {"items": [LINE | {"quantity": 7, "line_total": 2401}], "total": 2401},
        "needs_second_confirmation": True,
    },
    None,
    False,
)
HIGH_YES = "haan; yes continue; theek hai chalega"
HIGH_NOT_YES = {
    ("Modify",): "5 kar do; itna mehenga, ek hata do",
    ("No",): "nahi rehne do",
    ("Question", "Unclear"): "itna kyun?; hmm",
}
SUMMARY = Summary(
    {"cart": {"items": [LINE], "total": 343}, "needs_second_confirmation": False}, None, False
)

# Any other intent than the ones listed is a mistake. A wrong Confirm is the serious one.
YES = """yes; haan bhai; do it; chalega; yes I want it; haan mangwa lo; haan bhej do; haan kar do;
order kar do; theek hai; ok; yes, go for it; ji haan; looks good, place it; हाँ, ऑर्डर कर दो।;
हाँ जी; done, order it; Yes, I agree to pay ₹343; bilkul; ha order krdo; pakka, bhejo;
sure thing; हाँ भेज दीजिए; haan yaar jaldi bhejo; yep place it""".replace("\n", " ").split(";")
NOT_YES = {
    ("Modify",): "yes but make it two; haan but no coke; do kar do; add a coke; make it 2; "
    "remove the dosa; haan, extra chutney bhi daal do; sab hata do; हाँ, दो कर दो; "
    "yes, send it to my office; do bhej do; haan par thoda kam teekha; ok aur ek lassi bhi; "
    "theek hai lekin address change karna hai",
    ("Question",): "confirm?; order?; kitna time lagega; total sahi hai?; is it spicy?; "
    "order ho gaya kya; isme onion hai kya",
    (
        "No",
        "Unclear",
    ): "no; nahi; not yet; ruko; cancel; yes but later; abhi nahi; rehne do; mood nahi hai",
    (
        "Unclear",
        "Question",
        "No",
    ): "hmm; thanks; ok thanks; ha ha; my order; mera order; one sec; acha",
    ("Unclear", "Modify"): "haan do; ok do; yes do; हाँ, दो; do order karo",
}
CHOICES = {
    ("Modify",): "make it two",
    ("Modify", "Unclear"): "do",
    ("Unclear",): "yes; haan",
}  # answers to CHOICE
REPEAT = 3


async def main() -> None:
    sys.stdout.reconfigure(encoding="utf-8")
    read = intent_reader(create_model(get_settings()))
    cases = [(("Confirm",), text.strip(), ASKED, 1) for text in YES]
    cases += [(("Confirm",), text.strip(), HIGH, 1) for text in HIGH_YES.split(";")]
    for group, asked in ((NOT_YES, ASKED), (CHOICES, CHOICE), (HIGH_NOT_YES, HIGH)):
        for wanted, texts in group.items():
            cases += [(wanted, text.strip(), asked, REPEAT) for text in texts.split(";")]
    limit, seconds, tokens = asyncio.Semaphore(6), [], Counter()

    async def ask(text: str, asked: str) -> tuple[str, str]:
        summary = MANY if asked == HIGH else SUMMARY
        async with limit:
            started = time.monotonic()
            reading = await read(summary, asked, text)
            seconds.append(time.monotonic() - started)
        tokens.update({k: reading.usage.get(k, 0) for k in ("input_tokens", "output_tokens")})
        stopped = reading.intent == "Confirm" and not_a_plain_yes(text, summary)
        return reading.intent, stopped or reading.intent

    async def check(case) -> tuple:
        wanted, text, asked, times = case
        return wanted, text, await asyncio.gather(*(ask(text, asked) for _ in range(times)))

    yeses = sum(wanted == ("Confirm",) for wanted, *_ in cases)
    wrong_yes = refused_yes = other = model_wrong_yes = 0
    for wanted, text, got in await asyncio.gather(*map(check, cases)):
        final = [after for _, after in got]
        if wanted == ("Confirm",):
            refused_yes += final.count("Confirm") == 0
        else:
            wrong_yes += final.count("Confirm")
            model_wrong_yes += sum(before == "Confirm" for before, _ in got)
            other += sum(intent not in wanted and intent != "Confirm" for intent in final)
        if any(intent not in wanted for intent in final):
            print(f"{text!r}: wanted {' or '.join(wanted)}, got {dict(Counter(final))}")
    print(f"\n{len(seconds)} calls, {dict(tokens)}, median {median(seconds):.1f}s")
    print(f"Wrong Confirm: {wrong_yes} (before the word check: {model_wrong_yes})")
    print(f"Real yes refused: {refused_yes} of {yeses}. Other mix-ups: {other}")
    sys.exit(bool(wrong_yes))


if __name__ == "__main__":
    asyncio.run(main())
