// What the chat shows, and how each streamed event changes it. Pure functions, no network.

import type { ChatEvent, HistoryMessage, Order, Preview } from "./types";

export interface ToolCall {
  id: string;
  name: string;
  args: Record<string, unknown>;
  status: "running" | "ok" | "refused" | "stopped";
  summary: string;
}

export interface UserMessage {
  role: "user";
  text: string;
  onCall: boolean;
}

export interface AssistantMessage {
  role: "assistant";
  text: string;
  tools: ToolCall[];
  preview: Preview | null;
  /** The total is very high, so ask about the amount before showing the summary. */
  onlyWarning: boolean;
  orderIds: string[];
  status: "streaming" | "done" | "stopped" | "failed";
  error: string | null;
}

export type Message = UserMessage | AssistantMessage;

export interface ChatState {
  messages: Message[];
  orders: Record<string, Order>;
  /** Changing the address makes earlier previews invalid, so it hides their buttons. */
  previewsValidFrom: number;
  /** Calls that ended, and how many messages there were at that time. */
  calls: { after: number; seconds: number }[];
  /** How many messages there were when the newest call began. */
  callFrom: number;
}

export type ChatAction =
  | { type: "reset" }
  | { type: "loaded"; history: HistoryMessage[] }
  | { type: "sent"; text: string; onCall: boolean }
  | { type: "call_started" }
  | { type: "call_ended"; seconds: number }
  | { type: "event"; event: ChatEvent }
  | { type: "ended"; status: "done" | "stopped" | "failed"; error: string | null }
  | { type: "order_found"; order: Order }
  | { type: "order_updated"; order: Order }
  | { type: "address_changed" };

export const emptyChat: ChatState = { messages: [], orders: {}, previewsValidFrom: 0, calls: [], callFrom: 0 };

export function chatReducer(state: ChatState, action: ChatAction): ChatState {
  switch (action.type) {
    case "reset":
      return emptyChat;
    case "loaded":
      return { ...state, messages: fromHistory(action.history) };
    case "sent":
      return {
        ...state,
        messages: [
          ...state.messages,
          { role: "user", text: action.text, onCall: action.onCall },
          { ...newReply(), status: "streaming" },
        ],
      };
    case "call_started":
      return { ...state, callFrom: state.messages.length };
    case "call_ended":
      return {
        ...state,
        calls: [...state.calls, { after: state.messages.length, seconds: action.seconds }],
      };
    case "event":
      return applyEvent(state, action.event);
    case "ended":
      return updateReply(state, (reply) => ({
        ...reply,
        status: action.status,
        error: action.error,
        tools: reply.tools.map((tool) =>
          tool.status === "running" ? { ...tool, status: "stopped" } : tool,
        ),
      }));
    case "order_found": {
      const { order } = action;
      const shown = state.messages.some(
        (message) => message.role === "assistant" && message.orderIds.includes(order.order_id),
      );
      return shown ? keepOrder(state, order) : showOrder(state, order);
    }
    case "order_updated":
      return keepOrder(state, action.order);
    case "address_changed":
      return { ...state, previewsValidFrom: state.messages.length };
  }
}

function applyEvent(state: ChatState, event: ChatEvent): ChatState {
  switch (event.type) {
    case "text":
      return updateReply(state, (reply) => ({ ...reply, text: reply.text + event.data.delta }));
    case "tool_start":
      return updateReply(state, (reply) => ({
        ...reply,
        // Text after a tool call is a new thought, so it starts a new paragraph.
        text: reply.text && reply.text.trimEnd() + "\n\n",
        tools: [...reply.tools, { ...event.data, status: "running", summary: "" }],
      }));
    case "tool_end": {
      const { id, ok, summary } = event.data;
      return updateReply(state, (reply) => ({
        ...reply,
        tools: reply.tools.map((tool) =>
          tool.id === id ? { ...tool, status: ok ? "ok" : "refused", summary } : tool,
        ),
      }));
    }
    case "warning":
    case "preview":
      return updateReply(state, (reply) => ({
        ...reply,
        preview: event.data,
        onlyWarning: event.type === "warning",
      }));
    case "order":
      return showOrder(state, event.data);
    default:
      return state;
  }
}

function newReply(): AssistantMessage {
  return {
    role: "assistant",
    text: "",
    tools: [],
    preview: null,
    onlyWarning: false,
    orderIds: [],
    status: "done",
    error: null,
  };
}

/** The server saves each step of a reply separately, so join replies that follow each other. */
function fromHistory(history: HistoryMessage[]): Message[] {
  const messages: Message[] = [];
  for (const { role, text, on_call } of history) {
    const last = messages.at(-1);
    if (role === "user") messages.push({ role, text, onCall: on_call });
    else if (last?.role === "assistant") last.text += "\n\n" + text;
    else messages.push({ ...newReply(), text });
  }
  return messages;
}

/** Change the newest message, if it is a reply. */
function updateReply(
  state: ChatState,
  change: (reply: AssistantMessage) => AssistantMessage,
): ChatState {
  const last = state.messages.at(-1);
  if (last?.role !== "assistant") return state;
  return { ...state, messages: [...state.messages.slice(0, -1), change(last)] };
}

/** Show an order under the newest reply. Each order has one card, so remove any older one. */
function showOrder(state: ChatState, order: Order): ChatState {
  const messages = state.messages.map((message) =>
    message.role === "assistant"
      ? { ...message, orderIds: message.orderIds.filter((id) => id !== order.order_id) }
      : message,
  );
  if (messages.at(-1)?.role !== "assistant") messages.push(newReply());
  return updateReply({ ...keepOrder(state, order), messages }, (reply) => ({
    ...reply,
    orderIds: [...reply.orderIds, order.order_id],
  }));
}

/** Chat and live tracking both send orders. Keep whichever has seen more status changes. */
function keepOrder(state: ChatState, order: Order): ChatState {
  const known = state.orders[order.order_id];
  if (known && known.history.length > order.history.length) return state;
  return { ...state, orders: { ...state.orders, [order.order_id]: order } };
}

/** The last thing the user said on this call, and Genie's answer. Both are missing at first. */
export function lastTurnOnCall({ messages, callFrom }: ChatState) {
  const said = messages.findLastIndex((message) => message.role === "user");
  if (said < callFrom) return {};
  const reply = messages[said + 1];
  return {
    said: messages[said] as UserMessage,
    reply: reply?.role === "assistant" ? reply : undefined,
  };
}

/**
 * A call has done its job once an order was placed on it. If the user says more after that, the
 * call goes on until Genie's answer is not a question.
 */
export function callIsDone({ messages, callFrom }: ChatState): boolean {
  const last = messages.at(-1);
  if (last?.role !== "assistant" || last.status !== "done") return false;
  const thisCall = messages.slice(callFrom);
  const ordered = thisCall.filter(
    (message) =>
      message.role === "assistant" &&
      message.tools.some(({ name, status }) => name === "place_order" && status === "ok"),
  );
  return ordered.includes(last) || (ordered.length > 0 && !last.text.includes("?"));
}

export type PreviewState = "active" | "answered" | "changed";

/** Only the newest preview can be confirmed, and only while the cart still matches it. */
export function previewState(
  state: ChatState,
  index: number,
  preview: Preview,
  cartKey: string | null,
): PreviewState {
  if (state.messages.slice(index + 1).some((message) => message.role === "user")) return "answered";
  if (index < state.previewsValidFrom || cartKey !== keyOf(preview.cart)) return "changed";
  return "active";
}

/** Text that changes whenever the dishes, prices or quantities in a cart change. */
export function keyOf(cart: { items: { dish_id: string; price: number; quantity: number }[] }) {
  return cart.items
    .map((line) => `${line.dish_id}:${line.price}:${line.quantity}`)
    .sort()
    .join(",");
}
