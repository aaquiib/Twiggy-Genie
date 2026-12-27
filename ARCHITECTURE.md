# Architecture

```mermaid
flowchart LR
    Web[Next.js web app] -- REST --> API[REST routes]
    Web -- chat over SSE --> Genie[Genie agent, LangGraph]
    Genie -- MCP with the user's token --> MCP["MCP server /mcp"]
    Other[Claude Desktop, Cursor, Inspector] -- MCP with a user token --> MCP
    API --> Services[Service layer: all rules]
    MCP --> Services
    Services --> DB[(Postgres)]
    Genie -- chat memory --> DB
    Genie --> LLM[LLM provider]
    Web -- "calls: speech in, voice out" --> Voice[Voice routes]
    Voice --> Whisper[Whisper on Groq]
    Voice --> Rumik[Rumik text to speech]
```

REST, MCP and Genie run in one FastAPI process. REST and MCP are thin wrappers around `app/services`, so a rule cannot exist in one and be missing from the other. Genie has no private shortcut: it calls `/mcp` over HTTP like any outside client.

## Data model

```mermaid
erDiagram
    users ||--|| profiles : has
    users ||--o| carts : has
    carts ||--o{ cart_items : contains
    restaurants ||--o{ dishes : serves
    dishes ||--o{ cart_items : "is in"
    users ||--o{ confirmations : previews
    users ||--o{ orders : places
    restaurants ||--o{ orders : receives
    orders ||--|{ order_items : contains
    orders ||--|{ order_events : "moves through"
```

`order_items` copies each dish's name and price, so old orders stay correct if a menu changes. LangGraph keeps chat memory in its own `checkpoint*` tables.

## How an order becomes safe

1. **Add.** Diet, allergens, city and open status are checked. A refused dish never enters the cart.
2. **Preview.** Everything is checked again. The server creates a random confirmation id, stores only its hash, and ties it to the user and a fingerprint of the cart, prices and address.
3. **Place.** The id must exist, belong to the user, be unused and be under 10 minutes old. Placing an order ends all of the user's open previews. The rules run once more and the fingerprint must still match. A database lock means two simultaneous calls create one order.

**High totals.** Above ₹2,000, or above the user's budget, `place_order` refuses. The user must agree to the exact total, and that agreement counts only if the same cart was already previewed once.

**Price limits.** A limit named in the chat goes to search as `max_price` and to the preview as `max_total`, and a cart above it is refused. In Genie, a dish above the limit is first offered with its price. Code refuses to add it in the same turn in which nothing within the limit was found. If the user says yes to that price, it becomes the new limit, and the order still needs its own yes.

**Genie's own check.** In Genie, code reads the user's newest message. Only a plain yes to the preview shown just before it unlocks `place_order`. "Yes, but make it two" does not count.

## Calls with Genie

A call is a layer around the chat, not a second way to order. What the user says becomes a normal chat message, so the same rules and the same "yes" check apply, and the conversation stays in the chat.

1. **Listen.** The microphone stays open for the whole call. The browser finds where each sentence starts and ends, and sends it to `POST /api/voice/hear`. Whisper on Groq turns it into text; OpenAI is the backup.
2. **Think.** The text goes to `/api/chat` with the call's language, which makes Genie answer in that language and in short spoken sentences.
3. **Speak.** Each sentence goes to `POST /api/voice` as soon as it is written, and Rumik's speech is streamed back while it is being made.

**Interrupting.** Any sound while Genie talks pauses the voice at once, because it may be Genie's own echo. If the sound stops with the voice, it was an echo and Genie goes on from the same syllable. If it continues, it is the user: once their words arrive, the old reply is dropped and Genie answers the new message.

**Ending.** The call screen covers the chat until the call is over. Once an order is placed, Genie says goodbye and the web app hangs up 1.5 seconds later. If the user speaks in that time, the call goes on until Genie's answer is not a question.

**Noise must not become an order.** Speech models invent words from silence, and an invented "yes" would be dangerous. So a sound needs 120 ms without Genie's voice to count, Whisper's own doubts are respected, and a "yes" is still valid only right after a preview.

Both routes keep our keys on the server and limit use per user and per day.

## Trade-offs

| Decision | Why | Cost |
|---|---|---|
| Restaurant descriptions are never returned | Some contain prompt injections. Text that is not sent cannot do harm, while a filter can miss new wording | Clients lose a line of marketing text |
| The order timeline is saved when an order is placed; status is the latest event whose time has come | Needs no background job, survives restarts and lets the database sleep | A real kitchen would send live updates instead |
| One agent, not several | Ordering is one conversation; more agents add delay, cost and mistakes | One longer prompt |
| The first 80 letters of a reply are held back and checked | The model sometimes writes its private thoughts as the reply. Code drops those and asks again, before anyone reads or hears them | Text starts a fraction of a second later |
| Consent is checked by a word list | Predictable and testable. An unknown phrase means asking again, which is the safe mistake | Unusual ways of saying yes need a second try |
| Search filters one city's 500 dishes in Python | Lets the result explain why nothing matched | Would move into SQL for a large catalogue |
| Only `is_open` blocks orders; opening hours are shown | The dataset names `is_open` as the rule. `ENFORCE_OPEN_HOURS=true` turns hours on | The two can disagree |
| Rate limits and the daily voice limit are kept in memory | Simple with one server process | They reset on a restart, and need a shared store with more than one process |
| The server gets whole sentences, not a live stream of sound | Needs no open connection per call, and works with any speech-to-text service | Text appears after the user pauses, not word by word |

## Known limits

- With an outside client, the server can prove a preview happened, but not that a person said yes. That depends on the client. For the same reason, such a client could agree to a high total by itself, or preview again without the user's price limit. In Genie, code blocks the first case; the second depends on the model and is measured by the evals.
- Menus do not label some allergens, such as fish or sesame. Fish is matched by dish name. For others, Twiggy tells the user it cannot verify them.
- Travel time is an estimate: straight-line distance × 1.3 at 25 km/h.
