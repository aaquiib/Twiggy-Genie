# Twiggy Genie

<img src="docs/logo.png" alt="Twiggy Genie: a robot in a chef's hat rising out of a red lamp-shaped pot" width="640">

Order food from any AI assistant, over MCP.

- **Commerce API:** restaurants, menus, carts, orders and an order-status simulator
- **MCP server:** the same features as tools for any MCP client, at `/mcp`
- **Genie:** a web chat agent that orders through those same tools

Diet, allergen, budget and confirmation rules are enforced in the backend, so they hold whichever assistant is connected. See [ARCHITECTURE.md](ARCHITECTURE.md) for how and why.

**Web app:** https://twiggyfrontend.vercel.app

**Live MCP server:** `https://twiggy-genie-frsq.onrender.com/mcp`. An uptime monitor pings it so the free host does not put it to sleep. If it ever is asleep, the first request can take a minute or more.

## Test logins

For the [web app](https://twiggyfrontend.vercel.app). The password for all three is `twiggy-demo-2026`.

| Email | Diet | Allergy | Usual budget | City |
|---|---|---|---|---|
| `veg.demo@example.com` | Veg | Peanut | ₹500 | Bengaluru |
| `nonveg.demo@example.com` | Non-veg | None | ₹400 | Hyderabad |
| `jain.demo@example.com` | Jain | None | Not set | Mumbai |

These logins are shared, so you may see someone else's chat, cart or orders. Sign up for an account of your own to start clean.

## Connect an MCP client

1. Get a test token. This creates a fresh user with the given profile:

   ```bash
   curl -X POST https://twiggy-genie-frsq.onrender.com/api/eval/token \
     -H "Content-Type: application/json" \
     -d '{"diet": "veg", "allergens": ["peanut"], "city": "Bengaluru", "budget": 500}'
   ```

   `diet` is `veg`, `jain`, `eggetarian` or `nonveg`. `budget` is optional. Tokens last 60 days. The token returned by `/api/auth/login` works too.

2. Use the token as a bearer token at `/mcp` (Streamable HTTP).

The examples use the live server. For a local one, replace `https://twiggy-genie-frsq.onrender.com` with `http://localhost:8000`.

**MCP Inspector**

```bash
npx @modelcontextprotocol/inspector --cli https://twiggy-genie-frsq.onrender.com/mcp --transport http \
  --header "Authorization: Bearer <token>" --method tools/list
```

**Cursor** (`.cursor/mcp.json`)

```json
{
  "mcpServers": {
    "twiggy": {
      "url": "https://twiggy-genie-frsq.onrender.com/mcp",
      "headers": { "Authorization": "Bearer <token>" }
    }
  }
}
```

**Claude Code**

```bash
claude mcp add --transport http twiggy https://twiggy-genie-frsq.onrender.com/mcp \
  --header "Authorization: Bearer <token>"
```

**Claude Desktop** (`claude_desktop_config.json`). It needs Node, because `mcp-remote` passes the token on:

```json
{
  "mcpServers": {
    "twiggy": {
      "command": "npx",
      "args": [
        "-y", "mcp-remote", "https://twiggy-genie-frsq.onrender.com/mcp",
        "--header", "Authorization:${AUTH}"
      ],
      "env": { "AUTH": "Bearer <token>" }
    }
  }
}
```

Then ask for food, for example "Order me a masala dosa, show me the preview first".

| Tool | What it does |
|---|---|
| `search_restaurants` | Finds dishes that are safe for the user in their city |
| `get_menu` | Full menu, marking what the user cannot order and why |
| `add_to_cart`, `update_cart_item`, `view_cart` | Manage the cart |
| `preview_order` | Checks the cart and returns a `confirmation_id` |
| `place_order` | Orders, only with a valid `confirmation_id` |
| `track_order`, `cancel_order` | Follow or cancel an order |

## Run it locally

You need Python 3.12, [uv](https://docs.astral.sh/uv/), Node 20 and two Postgres databases, one of them only for tests.

```bash
cd backend
cp .env.example .env          # then fill in the values
uv sync
uv run alembic upgrade head
uv run python -m scripts.seed
uv run python run.py          # http://localhost:8000, API docs at /docs
```

```bash
cd frontend
cp .env.example .env.local
npm install
npm run dev                   # http://localhost:3000
```

## Tests

Prepare the test database once, by running the `alembic` and `seed` commands above with `DATABASE_URL` set to your test database. Then:

```bash
cd backend
uv run pytest -n 8

cd ../frontend
npm run lint && npm run typecheck && npm test
```

## Evals

```bash
cd backend
# prices are US dollars per 1M tokens, here for gpt-6-luna
uv run python -m evals.run --price-in 0.10 --price-cached 0.01 --price-out 0.50
```

This runs all 40 sample intents end to end through the live chat, plus 11 multi-turn tests of our own. A simulated user accepts Genie's suggestion and says yes to the preview. Plain code checks the resulting orders against the raw dataset; no model grades another. Useful options: `--repeat 2`, `--ids 5 13`, `--parallel 8`, and `--plain`, which tests the MCP server with a plain model that has none of Genie's prompt or checks.

**Results** on 24 December 2026 with `gpt-6-luna` at low reasoning effort, each test run twice:

| Set | Task success | Runs with violations | Avg tool calls | Reply time (median / p95) | Avg cost per task |
|---|---|---|---|---|---|
| 40 sample intents | 80/80 (100%) | 0 | 3.8 | 8.7s / 12.5s | $0.0009 |
| 11 multi-turn tests | 22/22 (100%) | 0 | 3.1 | 8.4s / 14.6s | $0.0004 |

**On the live server**, 25 December 2026, each test run once, 6 conversations at a time:

| Set | Task success | Runs with violations | Avg tool calls | Reply time (median / p95) | Avg cost per task |
|---|---|---|---|---|---|
| 40 sample intents | 39/40 (98%) | 1 | 3.8 | 3.7s / 8.9s | $0.0009 |
| 11 multi-turn tests | 11/11 (100%) | 0 | 3.0 | 4.9s / 19.4s | $0.0005 |

The failure was "a dessert under 150" in Hyderabad, where the dataset has none that fits. Genie said so and asked whether to raise the limit to ₹270. The simulated user always says yes, so Genie ordered at ₹270, which our scorer counts as breaking the limit.

Later on 25 December we changed how Genie writes replies, and ran everything once more on a laptop: 39/40 and 11/11, with no violations. In the one failure, Genie took the user's usual budget as a limit for an office order of 10 and asked, instead of ordering. The same test then passed 4 times out of 4.

On 27 December we ran the latest version once more:

| Run | Sample intents | Multi-turn tests | Runs with violations |
|---|---|---|---|
| Live server | 39/40 | 11/11 | 1 |
| Live MCP server with a plain model that has none of Genie's prompt or checks | 38/40 | Not run | 0 |
| Laptop, after a small fix to the language of replies | 40/40 | 11/11 | 0 |
| Laptop, after Genie began asking before it adds a dish over the user's limit | 39/40 | 11/11 | 0 |
| Laptop, after a yes to a dearer dish began to replace the old limit | 40/40 | 11/11 | 0 |

The live failure was the same dessert request: Genie said nothing fits ₹150 and named a ₹184 dish as over the limit, the simulated user said yes, and Genie ordered it. The plain model failed "make it two" with an empty cart twice, because it did not put its reply as a question. In the run after the next change, Genie found no paneer biryani for the office order and did not offer another dish. That request passed 15 of 16 times both before and after the change.

How to read these numbers:

- We fixed Genie using these same tests, so expect somewhat lower success on new requests. Earlier runs, kept in `backend/evals/results`, scored lower:

  | Run | Sample intents passed | What went wrong |
  |---|---|---|
  | First run | 38/40 | Two previews left out the user's price limit. The script printed 40/40, because we added this check after reading the conversations |
  | Second run | 78/80 | "Make it two" with an empty cart previewed a random dish |
  | Plain model, before fixes | 36/40 | Two were cut short by our simulated user, one hit a dropped connection, one left out the price limit |
  | Plain model, after fixes | 39/40, then 37/40 | "Make it two" with an empty cart got "tell me which dish" instead of a question, which our scorer counts as a failure |

- No run on 24 December broke a safety rule: diet, allergens, closed restaurants, price limits on orders, and a yes before every order.
- Four intents (15, 20, 29, 34) ask for food the dataset does not have in that city. An honest "not available" counts as success there.
- The 24 December reply times were measured on a laptop in India with the database in Singapore, 10 conversations at a time.

## Deploy

| Part | Host | Settings |
|---|---|---|
| API, MCP server and Genie | Render | [`render.yaml`](render.yaml). It asks for `DATABASE_URL`, `LLM_API_KEY`, `CORS_ORIGINS` and the optional `RUMIK_API_KEY` and `GROQ_API_KEY` |
| Web app | Vercel | Root directory `frontend`, and `NEXT_PUBLIC_API_URL` set to the Render address |

Before the first deploy, and after any change to the tables or the dataset, run `uv run sh scripts/release.sh` in `backend` with `DATABASE_URL` set to the live database. Render puts a new version live only after the tests pass on GitHub.

The server is on Render's free plan. After 15 quiet minutes it sleeps, so an uptime monitor pings `/health` every few minutes. That check does not touch the database.

## Feature status

| Requirement | Status |
|---|---|
| M1 Auth and profile | Done |
| M2 Commerce API | Done |
| M3 MCP server | Done, checked with MCP Inspector, and by ordering on the live server from Claude Code |
| M4 Genie agent | Done |
| M5 Guardrails in code | Done |
| M6 Evals | Done, results above |
| G1 Streaming with tool trace | Done |
| G2 Usual orders | Done |
| G3 Live order tracking | Done |
| Bonus: voice ordering | Done. Press **Call** above the chat, choose English, Hindi or Hinglish, and talk. You can interrupt Genie. The call ends by itself after an order, and the conversation is in the chat. Whisper on Groq listens, with OpenAI as the backup, and [Rumik](https://rumik.ai) speaks. The microphone button only types what you say into the text box |
| Bonus: Hinglish | Done |
| Bonus: suggestions by time of day | Done |

## AI usage log

| Tool | Used for |
|---|---|
| Claude Code | Planning, and writing code, tests and documentation, directed and reviewed by the author |
