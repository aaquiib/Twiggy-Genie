"use client";

import { useEffect, useEffectEvent, useState } from "react";
import { api, ApiError } from "./api";
import { isFinished } from "./format";
import type { Order } from "./types";

const FIRST_RETRY_MS = 1000;
const LONGEST_RETRY_MS = 15000;

/** Follow an order until it is delivered or cancelled, reconnecting whenever the stream drops. */
export function useOrderStream(order: Order, onChange: (order: Order) => void) {
  const [reconnecting, setReconnecting] = useState(false);
  const { order_id: orderId } = order;
  const finished = isFinished(order);
  const report = useEffectEvent(onChange);

  useEffect(() => {
    if (finished) return;
    const controller = new AbortController();
    const { signal } = controller;

    async function follow() {
      let delay = FIRST_RETRY_MS;
      while (!signal.aborted) {
        try {
          for await (const next of api.streamOrder(orderId, signal)) {
            // The server sends the current status first, so nothing is missed between tries.
            setReconnecting(false);
            delay = FIRST_RETRY_MS;
            report(next);
            if (isFinished(next)) return;
          }
        } catch (problem) {
          if (problem instanceof ApiError && problem.status === 404) return;
        }
        if (signal.aborted) return;
        setReconnecting(true);
        await wait(delay, signal);
        delay = Math.min(delay * 2, LONGEST_RETRY_MS);
      }
    }

    void follow();
    return () => controller.abort();
  }, [orderId, finished]);

  return reconnecting && !finished;
}

function wait(milliseconds: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    const timer = setTimeout(resolve, milliseconds);
    signal.addEventListener("abort", () => {
      clearTimeout(timer);
      resolve();
    });
  });
}
