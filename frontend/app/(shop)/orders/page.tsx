"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { BillLines } from "@/components/bill-lines";
import { Icon } from "@/components/icon";
import { Notice } from "@/components/notice";
import { OrderCard } from "@/components/orders/order-card";
import { useShop } from "@/components/shop-provider";
import { api } from "@/lib/api";
import { clock, day, isFinished, rupees } from "@/lib/format";
import type { Order } from "@/lib/types";

export default function OrdersPage() {
  const { chat } = useShop();
  const [orders, setOrders] = useState<Order[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    api.listOrders().then(
      (loaded) => {
        setOrders(loaded);
        setError(null);
      },
      (problem: Error) => setError(problem.message),
    );
  }, []);
  useEffect(load, [load]);

  function update(changed: Order) {
    setOrders((all) =>
      all ? all.map((order) => (order.order_id === changed.order_id ? changed : order)) : all,
    );
    chat.updateOrder(changed);
  }

  return (
    <main className="flex-1 overflow-y-auto">
      <div className="mx-auto max-w-2xl px-4 py-8">
        <h1 className="mb-6 text-3xl">Your orders</h1>
        {error ? (
          <Notice
            action={
              <button type="button" onClick={load} className="btn underline">
                Try again
              </button>
            }
          >
            {error}
          </Notice>
        ) : orders === null ? (
          <div role="status" aria-label="Loading your orders" className="space-y-3">
            <div className="skeleton h-16" />
            <div className="skeleton h-16" />
            <div className="skeleton h-16" />
          </div>
        ) : orders.length === 0 ? (
          <div>
            <p className="mb-4 text-ink-soft">No orders yet. Your first one will show up here.</p>
            <Link href="/" className="btn btn-primary">
              Find something to eat
            </Link>
          </div>
        ) : (
          <>
            <div className="mb-6 space-y-4 empty:hidden">
              {orders
                .filter((order) => !isFinished(order))
                .map((order) => (
                  <OrderCard key={order.order_id} order={order} onChange={update} />
                ))}
            </div>
            <ul className="divide-y divide-line border-y border-line empty:hidden">
              {orders.filter(isFinished).map((order) => (
                <PastOrder key={order.order_id} order={order} />
              ))}
            </ul>
          </>
        )}
      </div>
    </main>
  );
}

function PastOrder({ order }: { order: Order }) {
  const cancelled = order.status === "CANCELLED";
  return (
    <li>
      <details className="group">
        <summary className="flex list-none items-center gap-3 py-3">
          <span className="min-w-0 flex-1 leading-snug">
            <span className="block font-semibold">{order.restaurant_name}</span>
            <span className="text-ink-soft">
              {day(order.placed_at)}, {clock(order.placed_at)}
            </span>
          </span>
          <span className="text-right leading-snug">
            <span className="block font-semibold tabular-nums">{rupees(order.total)}</span>
            <span className={cancelled ? "text-chilli" : "text-leaf"}>
              {cancelled ? "Cancelled" : "Delivered"}
            </span>
          </span>
          <Icon name="chevron" className="size-5 transition-transform group-open:rotate-180" />
        </summary>
        <div className="pb-5">
          <BillLines items={order.items} total={order.total} />
          <p className="mt-2 text-ink-soft">Delivery address: {order.delivery_address}</p>
        </div>
      </details>
    </li>
  );
}
