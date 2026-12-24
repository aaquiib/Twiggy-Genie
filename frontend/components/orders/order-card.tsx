"use client";

import { useState } from "react";
import { Icon } from "@/components/icon";
import { api } from "@/lib/api";
import { clock, ORDER_HEADLINES, ORDER_STEPS, plural, rupees, itemCount } from "@/lib/format";
import type { Order } from "@/lib/types";
import { useOrderStream } from "@/lib/use-order-stream";

interface Props {
  order: Order;
  onChange: (order: Order) => void;
}

/** One order with its five delivery steps, kept up to date by the order stream. */
export function OrderCard({ order, onChange }: Props) {
  const reconnecting = useOrderStream(order, onChange);
  const [cancelling, setCancelling] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function cancel() {
    setCancelling(true);
    setError(null);
    try {
      onChange(await api.cancelOrder(order.order_id));
    } catch (problem) {
      setError((problem as Error).message);
    } finally {
      setCancelling(false);
    }
  }

  return (
    <section aria-label={`Order from ${order.restaurant_name}`} className="rounded-xl bg-ink p-4 text-white">
      <h2 aria-live="polite" className="text-xl [font-stretch:90%]">
        {ORDER_HEADLINES[order.status]}
      </h2>
      <p className="text-white/80">
        {order.restaurant_name}, {plural(itemCount(order), "item")}, {rupees(order.total)}
      </p>

      <OrderSteps order={order} />

      <p className="text-sm text-white/80">
        {order.status !== "CANCELLED" && `Estimated time ${order.eta_minutes} min. `}
        To {order.delivery_address}
      </p>
      <p role="status" className="text-sm text-turmeric empty:hidden">
        {reconnecting && "Connection lost. Reconnecting…"}
      </p>
      {error && (
        <p role="alert" className="mt-2 flex items-center gap-2 text-turmeric">
          <Icon name="warning" className="size-4" />
          {error}
        </p>
      )}
      {order.can_cancel && (
        <button
          type="button"
          onClick={cancel}
          disabled={cancelling}
          className="btn mt-3 border border-white/60 hover:bg-white/10 focus-visible:outline-turmeric"
        >
          {cancelling ? "Cancelling…" : "Cancel order"}
        </button>
      )}
    </section>
  );
}

/** A column on phones and a row on wider screens. */
function OrderSteps({ order }: { order: Order }) {
  const cancelled = order.status === "CANCELLED";
  return (
    <ol className="my-4 grid gap-1 sm:grid-cols-5 sm:gap-2">
      {ORDER_STEPS.map(({ status, label }) => {
        const reachedAt = order.history.find((event) => event.status === status)?.at;
        const current = order.status === status;
        const bar = reachedAt ? (cancelled ? "bg-white/50" : "bg-turmeric") : "bg-white/20";
        return (
          <li
            key={status}
            aria-current={current ? "step" : undefined}
            className="flex items-stretch gap-3 sm:flex-col sm:gap-1.5"
          >
            <span className={`w-1.5 shrink-0 rounded-full sm:h-1.5 sm:w-auto ${bar}`} />
            <span
              className={`flex flex-1 justify-between py-0.5 leading-snug sm:block ${
                current ? "font-semibold text-turmeric" : reachedAt ? "" : "text-white/70"
              }`}
            >
              {label}
              <span className="block text-sm font-normal text-white/80 tabular-nums">
                {reachedAt ? clock(reachedAt) : <span className="sr-only">not yet</span>}
              </span>
            </span>
          </li>
        );
      })}
    </ol>
  );
}
