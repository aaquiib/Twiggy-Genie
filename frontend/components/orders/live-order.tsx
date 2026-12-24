"use client";

import type { GenieMood } from "@/components/art/genie";
import { Notice } from "@/components/notice";
import { clock, isFinished, ORDER_HEADLINES, ORDER_STEPS, rupees } from "@/lib/format";
import type { Order, OrderStatus } from "@/lib/types";
import { DeliveryStreet } from "./delivery-street";
import { useLiveOrder, type LiveOrderProps } from "./use-live-order";

interface Stop {
  says: string;
  mood: GenieMood;
  ride: number;
  pan: number;
  bubbleLeft: number;
}

/** Where Genie is on the road, and what he says there. */
const STOPS: Record<Exclude<OrderStatus, "CANCELLED">, Stop> = {
  PLACED: { says: "Order chala gaya!", mood: "normal", ride: 8, pan: 0, bubbleLeft: 0 },
  ACCEPTED: { says: "Restaurant ne haan bol diya.", mood: "happy", ride: 272, pan: 0.24, bubbleLeft: -30 },
  PREPARING: { says: "Khushbu aa rahi hai…", mood: "normal", ride: 548, pan: 0.56, bubbleLeft: 48 },
  OUT_FOR_DELIVERY: { says: "Bas aa raha hoon!", mood: "happy", ride: 840, pan: 0.88, bubbleLeft: -10 },
  DELIVERED: { says: "Garma garam! Enjoy karo.", mood: "cheer", ride: 968, pan: 1, bubbleLeft: -40 },
};

/** The newest order, shown as Genie's ride to the door. Children sit beside the order's details. */
export function LiveOrder({ order, onChange, children }: LiveOrderProps & { children?: React.ReactNode }) {
  const { reconnecting, cancelling, error, cancel } = useLiveOrder({ order, onChange });
  const { status } = order;
  const cancelled = status === "CANCELLED";
  const delivered = status === "DELIVERED";
  // A cancelled order stays where it had got to.
  const lastStep = ORDER_STEPS.findLast((step) => order.history.some((event) => event.status === step.status));
  const reached = cancelled ? (lastStep?.status ?? "PLACED") : status;
  const stop = STOPS[reached as keyof typeof STOPS];

  return (
    <>
      <section aria-label={`Order from ${order.restaurant_name}`}>
        <DeliveryStreet
          {...stop}
          {...(cancelled && { says: "Theek hai, cancel kar diya.", mood: "normal" })}
          shop={order.restaurant_name}
          driving={status === "OUT_FOR_DELIVERY"}
          delivered={delivered}
          className="h-[420px]"
        >
          <div className="absolute top-3 right-4 left-4 max-w-3xl sm:left-6">
            <h2 aria-live="polite" className="text-[clamp(1.7rem,3.6vw,2.9rem)] leading-[1.05] font-extrabold">
              {ORDER_HEADLINES[status]}
            </h2>
            <p className="mt-0.5 text-lg leading-snug">
              {cancelled
                ? "Nothing will be delivered."
                : delivered
                  ? "Delivered to your door."
                  : "Follow Genie to your door."}
            </p>
          </div>
        </DeliveryStreet>
        <Steps order={order} />
      </section>

      <div className="mx-auto flex max-w-7xl flex-wrap gap-x-12 gap-y-8 px-4 py-5 sm:px-6">
        <section aria-label="This order" className="min-w-0 flex-[1_1_18rem]">
          <ul className="space-y-1 font-display text-2xl leading-tight font-bold">
            {order.items.map((line) => (
              <li key={line.dish_id}>
                {line.quantity} {line.name}
              </li>
            ))}
          </ul>
          <p className="mt-1.5">{order.restaurant_name}</p>
          <p className="mt-1.5 flex flex-wrap items-baseline gap-x-3.5">
            <strong className="font-display text-[2.5rem] leading-tight font-extrabold tabular-nums">
              {rupees(order.total)}
            </strong>
            {!isFinished(order) && `about ${order.eta_minutes} min`}
          </p>
          <p className="mt-1.5">To {order.delivery_address}</p>
          <p role="status" className="mt-2 font-semibold text-chilli empty:hidden">
            {reconnecting && "Connection lost. Reconnecting…"}
          </p>
          {error && (
            <div className="mt-3">
              <Notice>{error}</Notice>
            </div>
          )}
          {order.can_cancel && (
            <button
              type="button"
              onClick={cancel}
              disabled={cancelling}
              className="btn mt-3 border-2 border-chilli text-chilli hover:bg-chilli-soft"
            >
              {cancelling ? "Cancelling…" : "Cancel order"}
            </button>
          )}
        </section>
        {children}
      </div>
    </>
  );
}

function Steps({ order }: { order: Order }) {
  const cancelled = order.status === "CANCELLED";
  return (
    <div className="bg-white px-2 py-2 sm:px-6">
      <ol aria-label="Order steps" className="mx-auto grid max-w-7xl grid-cols-5 gap-1">
        {ORDER_STEPS.map(({ status, label }) => {
          const reachedAt = order.history.find((event) => event.status === status)?.at;
          const current = order.status === status;
          const bar = !reachedAt ? "bg-line" : cancelled ? "bg-edge" : "bg-turmeric";
          return (
            <li
              key={status}
              aria-current={current ? "step" : undefined}
              className={`rounded-lg px-0.5 py-1.5 text-center text-[clamp(0.8rem,1.5vw,1.125rem)] leading-tight font-bold ${
                current ? "bg-ink text-white" : reachedAt ? "" : "text-ink-soft"
              }`}
            >
              <span className={`mx-1.5 mb-1.5 block h-1.5 rounded-full ${bar}`} />
              {label}
              <span className="block min-h-[1.25em] text-[clamp(0.8rem,1.2vw,0.95rem)] font-normal tabular-nums">
                {reachedAt ? clock(reachedAt) : <span className="sr-only">not yet</span>}
              </span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
