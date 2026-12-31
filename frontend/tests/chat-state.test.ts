import assert from "node:assert/strict";
import { test } from "node:test";
import {
  callIsDone,
  chatReducer,
  emptyChat,
  keyOf,
  lastTurnOnCall,
  previewState,
  type AssistantMessage,
  type ChatAction,
  type ChatState,
} from "../lib/chat-state";
import type { Cart, ChatEvent, Order, OrderStatus, Preview } from "../lib/types";

const run = (actions: ChatAction[], from: ChatState = emptyChat) => actions.reduce(chatReducer, from);
const event = (event: ChatEvent): ChatAction => ({ type: "event", event });
const reply = (state: ChatState, index = -1) => state.messages.at(index) as AssistantMessage;
const ended: ChatAction = { type: "ended", status: "done", error: null };

const cart = (quantity: number): Cart => ({
  restaurant_id: "R001",
  restaurant_name: "Chaat Hub 1",
  items: [{ dish_id: "D0001", name: "Dosa", price: 100, quantity, line_total: 100 * quantity }],
  total: 100 * quantity,
  eta_minutes: 30,
});

const preview: Preview = {
  confirmation_id: "conf_1",
  expires_at: "2026-12-24T10:00:00Z",
  cart: cart(1),
  delivery_address: "1 MG Road",
  needs_second_confirmation: false,
  warnings: [],
};

const order = (...statuses: OrderStatus[]): Order => ({
  order_id: "order-1",
  status: statuses.at(-1)!,
  restaurant_id: "R001",
  restaurant_name: "Chaat Hub 1",
  items: cart(1).items,
  total: 100,
  delivery_address: "1 MG Road",
  eta_minutes: 30,
  placed_at: "2026-12-24T10:00:00Z",
  history: statuses.map((status) => ({ status, at: "2026-12-24T10:00:00Z" })),
  can_cancel: true,
});

test("builds a reply from streamed text and tool calls", () => {
  const state = run([
    { type: "sent", text: "dosa", onCall: false },
    event({ type: "text", data: { delta: "Let me " } }),
    event({ type: "text", data: { delta: "look." } }),
    event({ type: "tool_start", data: { id: "1", name: "add_to_cart", args: { dish_id: "D1" } } }),
    event({ type: "tool_end", data: { id: "1", name: "add_to_cart", ok: false, summary: "Soy" } }),
    event({ type: "tool_start", data: { id: "2", name: "view_cart", args: {} } }),
    event({ type: "text", data: { delta: "Sorry." } }),
    { type: "ended", status: "stopped", error: null },
  ]);
  assert.equal(reply(state).text, "Let me look.\n\nSorry.");
  assert.deepEqual(
    reply(state).tools.map((tool) => tool.status),
    ["refused", "stopped"],
  );
});

test("joins saved replies that follow each other", () => {
  const state = run([
    {
      type: "loaded",
      history: [
        { role: "user", text: "hi", on_call: false },
        { role: "assistant", text: "One.", on_call: false },
        { role: "assistant", text: "Two.", on_call: false },
      ],
    },
  ]);
  assert.equal(state.messages.length, 2);
  assert.equal(reply(state).text, "One.\n\nTwo.");
});

test("a preview can be confirmed only while it is newest and matches the cart", () => {
  const shown = run([{ type: "sent", text: "order", onCall: false }, event({ type: "preview", data: preview }), ended]);
  const check = (state: ChatState, now: Cart) => previewState(state, 1, preview, keyOf(now));

  assert.equal(check(shown, cart(1)), "active");
  assert.equal(check(shown, cart(2)), "changed");
  assert.equal(check(run([{ type: "address_changed" }], shown), cart(1)), "changed");
  assert.equal(check(run([{ type: "sent", text: "Not yet", onCall: false }], shown), cart(1)), "answered");
});

test("a high total shows only a warning until the summary arrives", () => {
  const sent = { type: "sent", text: "order", onCall: false } as const;
  const warned = run([sent, event({ type: "warning", data: preview }), ended]);
  assert.equal(reply(warned).onlyWarning, true);
  const agreed = run([sent, event({ type: "preview", data: preview }), ended], warned);
  assert.equal(reply(agreed).onlyWarning, false);
});

test("shows each order once, under the newest reply, and never goes back in time", () => {
  const state = run([
    { type: "sent", text: "yes", onCall: false },
    event({ type: "order", data: order("PLACED") }),
    ended,
    { type: "order_updated", order: order("PLACED", "ACCEPTED") },
    { type: "sent", text: "where is it?", onCall: false },
    event({ type: "order", data: order("PLACED") }),
  ]);
  assert.deepEqual(reply(state, 1).orderIds, []);
  assert.deepEqual(reply(state).orderIds, ["order-1"]);
  assert.equal(state.orders["order-1"].status, "ACCEPTED");

  // Finding the order again after a dropped connection must not move its card.
  const later = run([ended, { type: "sent", text: "hi", onCall: false }, ended], state);
  const found = run([{ type: "order_found", order: order("PLACED") }], later);
  assert.deepEqual(reply(found, 3).orderIds, ["order-1"]);
});

test("a call is done after its order, unless Genie then asks something", () => {
  const turn = (onCall: boolean, text: string, tool?: string, ok = true): ChatAction[] => [
    { type: "sent", text: "haan", onCall },
    ...(tool
      ? [
          event({ type: "tool_start", data: { id: tool, name: tool, args: {} } }),
          event({ type: "tool_end", data: { id: tool, name: tool, ok, summary: "" } }),
        ]
      : []),
    event({ type: "text", data: { delta: text } }),
    ended,
  ];
  const placed = run(turn(true, "Order placed. Bye!", "place_order"));
  assert.ok(callIsDone(placed));
  assert.ok(!callIsDone(run(turn(true, "Order placed.", "place_order").slice(0, -1)))); // still writing
  assert.ok(!callIsDone(run(turn(true, "Shall I order?", "preview_order"))));
  assert.ok(!callIsDone(run(turn(true, "I need a yes first.", "place_order", false))));

  assert.ok(!callIsDone(run(turn(true, "Cancel it?"), placed)));
  assert.ok(callIsDone(run(turn(true, "Cancelled. Bye!", "cancel_order"), placed)));

  // An order from an earlier call, or a typed one, does not end this call.
  const later = run([{ type: "call_ended", seconds: 60 }, { type: "call_started" }], placed);
  assert.deepEqual(lastTurnOnCall(later), {});
  assert.ok(!callIsDone(later));
  assert.ok(!callIsDone(run(turn(true, "Two options for you."), later)));
  const typed = run([...turn(false, "Order placed.", "place_order"), { type: "call_started" }]);
  assert.ok(!callIsDone(typed));
  const options = run(turn(true, "Two options for you."), typed);
  assert.ok(!callIsDone(options));
  assert.equal(lastTurnOnCall(options).said?.text, "haan");
  assert.equal(lastTurnOnCall(options).reply?.text, "Two options for you.");
});
