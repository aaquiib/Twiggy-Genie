"use client";

import { useCallback, useEffect, useReducer, useRef, useState } from "react";
import { api, ApiError } from "./api";
import { chatReducer, emptyChat } from "./chat-state";
import { isFinished } from "./format";
import { getConversationId, setConversationId } from "./session";
import type { CallLanguage, Cart, Order, SummaryTap } from "./types";
import { stopSpeaking } from "./speech";

const DROPPED = "The connection dropped. Check your cart and orders before you try again.";

/** Friendlier words for refusals that can happen before a reply starts. */
const PROBLEMS: Record<string, string> = {
  CHAT_OFF: "Genie is not available right now. Your cart and orders still work.",
  CHAT_LIMIT: "Genie has answered all it can today. Please come back tomorrow.",
  RATE_LIMITED: "That was a lot of messages at once. Wait a minute, then try again.",
  BUSY: "Genie is still finishing your last message. Try again in a few seconds.",
};

const explain = (problem: unknown) =>
  problem instanceof ApiError ? (PROBLEMS[problem.code] ?? problem.message) : DROPPED;

interface Options {
  onCart: (cart: Cart) => void;
  refreshCart: () => void;
}

export function useChat({ onCart, refreshCart }: Options) {
  const [state, dispatch] = useReducer(chatReducer, emptyChat);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const currentRun = useRef<AbortController | null>(null);
  const call = useRef<CallLanguage | null>(null);
  const finished = useRef<Promise<void>>(Promise.resolve());

  const findActiveOrders = useCallback(async (signal?: AbortSignal) => {
    const orders = await api.listOrders(signal).catch(() => []);
    if (signal?.aborted) return;
    for (const order of orders.filter((order) => !isFinished(order)).reverse()) {
      dispatch({ type: "order_found", order });
    }
  }, []);

  /** Bring back the conversation and any order on its way after a page reload. */
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;

    async function load() {
      const id = getConversationId();
      try {
        if (id) {
          const { messages } = await api.getChat(id, signal);
          dispatch({ type: "loaded", history: messages });
        }
      } catch (problem) {
        if (signal.aborted) return;
        if (problem instanceof ApiError && problem.status === 404) setConversationId(null);
        else setLoadError(explain(problem));
      }
      await findActiveOrders(signal);
      if (!signal.aborted) setLoading(false);
    }

    void load();
    return () => controller.abort();
  }, [loadAttempt, findActiveOrders]);

  useEffect(() => () => currentRun.current?.abort(), []); // on logout

  /** Send a message. It waits its turn unless it may interrupt the reply being written. */
  async function send(
    text: string,
    { interrupt = false, button = null }: { interrupt?: boolean; button?: SummaryTap | null } = {},
  ) {
    if (loading) return;
    if (currentRun.current && interrupt) {
      currentRun.current.abort();
      await finished.current;
    }
    if (currentRun.current) return;
    finished.current = reply(text, button);
    await finished.current;
  }

  async function reply(text: string, button: SummaryTap | null) {
    const run = new AbortController();
    currentRun.current = run;
    stopSpeaking();
    dispatch({ type: "sent", text, onCall: call.current !== null });

    let complete = false;
    let error: string | null = null;
    try {
      const events = api.sendChat(text, getConversationId(), call.current, button, run.signal);
      for await (const event of events) {
        if (run.signal.aborted) break;
        if (event.type === "conversation") setConversationId(event.data.conversation_id);
        else if (event.type === "cart") onCart(event.data);
        else if (event.type === "error") error = event.data.message;
        else if (event.type === "done") complete = true;
        else dispatch({ type: "event", event });
      }
      if (!complete) error ??= DROPPED;
    } catch (problem) {
      error = explain(problem);
    }

    if (currentRun.current !== run) return; // "New chat" already replaced this conversation
    currentRun.current = null;
    if (run.signal.aborted) dispatch({ type: "ended", status: "stopped", error: null });
    else dispatch({ type: "ended", status: error ? "failed" : "done", error });

    if (!complete) {
      // Genie may have changed the cart or placed the order just before the stream ended.
      refreshCart();
      void findActiveOrders();
    }
  }

  function stop() {
    currentRun.current?.abort();
  }

  function newChat() {
    currentRun.current?.abort();
    currentRun.current = null;
    stopSpeaking();
    setConversationId(null);
    setLoadError(null);
    dispatch({ type: "reset" });
    refreshCart();
    void findActiveOrders();
  }

  const last = state.messages.at(-1);
  return {
    state,
    loading,
    loadError,
    streaming: last?.role === "assistant" && last.status === "streaming",
    send,
    stop,
    newChat,
    retryLoad: () => {
      setLoading(true);
      setLoadError(null);
      setLoadAttempt((attempt) => attempt + 1);
    },
    updateOrder: useCallback((order: Order) => dispatch({ type: "order_updated", order }), []),
    /** Messages sent during a call get short answers in its language. */
    setCall: useCallback((language: CallLanguage | null) => {
      call.current = language;
    }, []),
    callStarted: () => dispatch({ type: "call_started" }),
    callEnded: (seconds: number) => dispatch({ type: "call_ended", seconds }),
    addressChanged: () => dispatch({ type: "address_changed" }),
  };
}
