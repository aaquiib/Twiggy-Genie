// The only module that talks to the backend.

import { getToken, signOut } from "./session";
import { readEvents } from "./sse";
import type { CallLanguage, Cart, ChatEvent, HistoryMessage, Order, Profile, ProfileIn, SummaryTap } from "./types";

const API_URL = (process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000").replace(/\/$/, "");

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

interface Options {
  method?: "GET" | "POST" | "PUT";
  body?: unknown;
  /** Raw sound to send instead of JSON. */
  sound?: Int16Array<ArrayBuffer>;
  signal?: AbortSignal;
}

async function request(path: string, { method = "GET", body, sound, signal }: Options = {}) {
  const token = getToken();
  const headers = new Headers();
  if (token) headers.set("Authorization", `Bearer ${token}`);
  if (body !== undefined) headers.set("Content-Type", "application/json");
  if (sound) headers.set("Content-Type", "application/octet-stream");

  let response: Response;
  try {
    response = await fetch(API_URL + path, {
      method,
      headers,
      body: sound ?? (body === undefined ? undefined : JSON.stringify(body)),
      signal,
    });
  } catch (error) {
    if (signal?.aborted) throw error;
    throw new ApiError(0, "OFFLINE", "Can't reach Twiggy. Check your connection and try again.");
  }
  if (response.ok) return response;

  // Without a token, 401 means a wrong password rather than an ended session.
  if (response.status === 401 && token && token === getToken()) signOut("expired");
  throw await toError(response);
}

/** Read either of the backend's error shapes: our own, or FastAPI's list of invalid fields. */
async function toError(response: Response): Promise<ApiError> {
  const body = await response.json().catch(() => null);
  if (body?.error) {
    return new ApiError(response.status, body.error.code, body.error.message);
  }
  if (Array.isArray(body?.detail)) {
    const problems = body.detail.map(({ loc, msg }: { loc: string[]; msg: string }) => {
      const field = String(loc.at(-1)).replaceAll("_", " ");
      return `${field}: ${msg.replace(/^Value error, /, "")}`;
    });
    return new ApiError(response.status, "INVALID", problems.join(". "));
  }
  return new ApiError(response.status, "UNKNOWN", "Something went wrong. Please try again.");
}

async function json<T>(path: string, options?: Options): Promise<T> {
  return (await request(path, options)).json();
}

async function* events(path: string, options: Options) {
  const response = await request(path, options);
  if (response.body) yield* readEvents(response.body);
}

export const api = {
  signUp: (email: string, password: string, profile: ProfileIn) =>
    json<{ token: string }>("/api/auth/signup", {
      method: "POST",
      body: { email, password, profile },
    }),
  logIn: (email: string, password: string) =>
    json<{ token: string }>("/api/auth/login", { method: "POST", body: { email, password } }),

  getProfile: () => json<Profile>("/api/profile"),
  saveProfile: (profile: ProfileIn) =>
    json<Profile>("/api/profile", { method: "PUT", body: profile }),

  getCart: () => json<Cart>("/api/cart"),
  /** Quantity 0 removes the dish. */
  setQuantity: (dishId: string, quantity: number) =>
    json<Cart>(`/api/cart/items/${encodeURIComponent(dishId)}`, {
      method: "PUT",
      body: { quantity },
    }),

  listOrders: (signal?: AbortSignal) => json<Order[]>("/api/orders", { signal }),
  cancelOrder: (orderId: string) =>
    json<Order>(`/api/orders/${orderId}/cancel`, { method: "POST" }),
  async *streamOrder(orderId: string, signal: AbortSignal): AsyncGenerator<Order> {
    for await (const { event, data } of events(`/api/orders/${orderId}/stream`, { signal })) {
      if (event === "order") yield JSON.parse(data);
    }
  },

  /** Genie's voice, as raw sound that starts to arrive while the rest is being made. */
  async speak(text: string, signal: AbortSignal): Promise<ReadableStream<Uint8Array>> {
    const response = await request("/api/voice", { method: "POST", body: { text }, signal });
    if (!response.body) throw new ApiError(502, "VOICE_FAILED", "No sound arrived.");
    return response.body;
  },
  /** Write down what was said. The text is empty if there were no words in the sound. */
  hear: (sound: Int16Array<ArrayBuffer>, language: CallLanguage, signal: AbortSignal) =>
    json<{ text: string }>(`/api/voice/hear?language=${language}`, {
      method: "POST",
      sound,
      signal,
    }),

  getChat: (conversationId: string, signal?: AbortSignal) =>
    json<{ messages: HistoryMessage[] }>(`/api/chat/${conversationId}`, { signal }),
  async *sendChat(
    message: string,
    conversationId: string | null,
    call: CallLanguage | null,
    button: SummaryTap | null,
    signal: AbortSignal,
  ): AsyncGenerator<ChatEvent> {
    const body = { message, conversation_id: conversationId, call, button };
    for await (const { event, data } of events("/api/chat", { method: "POST", body, signal })) {
      yield { type: event, data: JSON.parse(data) } as ChatEvent;
    }
  },
};
