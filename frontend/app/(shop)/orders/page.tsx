"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Notice } from "@/components/notice";
import { QuietStreet } from "@/components/orders/delivery-street";
import { LiveOrder } from "@/components/orders/live-order";
import { OrderCard } from "@/components/orders/order-card";
import { PastBills } from "@/components/orders/past-bills";
import { useShop } from "@/components/shop-provider";
import { api } from "@/lib/api";
import { isFinished } from "@/lib/format";
import type { Order } from "@/lib/types";

const PAGE = "mx-auto max-w-7xl px-4 py-6 sm:px-6";

export default function OrdersPage() {
  const { chat } = useShop();
  const [orders, setOrders] = useState<Order[] | null>(null);
  // The order on the street. It stays there after it is delivered, until the user leaves the page.
  const [watchedId, setWatchedId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    api.listOrders().then(
      (loaded) => {
        setOrders(loaded);
        setWatchedId(loaded.find((order) => !isFinished(order))?.order_id ?? null);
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

  const watched = orders?.find((order) => order.order_id === watchedId);
  const others = orders?.filter((order) => order !== watched) ?? [];
  const alsoActive = others.filter((order) => !isFinished(order));
  const past = others.filter(isFinished);

  return (
    <main className="relative min-h-0 flex-1 overflow-y-auto bg-turmeric-soft">
      <h1 className="sr-only">Your orders</h1>
      {error ? (
        <div className={PAGE}>
          <Notice
            action={
              <button type="button" onClick={load} className="btn underline">
                Try again
              </button>
            }
          >
            {error}
          </Notice>
        </div>
      ) : orders === null ? (
        <div role="status" aria-label="Loading your orders">
          <div className="skeleton h-[345px] rounded-none" />
          <div className={`${PAGE} space-y-3`}>
            <div className="skeleton h-10 max-w-md" />
            <div className="skeleton h-28 max-w-md" />
          </div>
        </div>
      ) : watched ? (
        <LiveOrder order={watched} onChange={update}>
          {others.length > 0 && (
            <div className="min-w-0 flex-[2_1_20rem] space-y-8">
              {alsoActive.length > 0 && (
                <section aria-labelledby="also-active" className="space-y-4">
                  <h2 id="also-active" className="text-2xl">
                    Also on its way
                  </h2>
                  {alsoActive.map((order) => (
                    <OrderCard key={order.order_id} order={order} onChange={update} />
                  ))}
                </section>
              )}
              {past.length > 0 && <PastBills orders={past} />}
            </div>
          )}
        </LiveOrder>
      ) : (
        <>
          <QuietStreet
            says={past.length > 0 ? "Koi order raaste mein nahi hai." : "Pehla order kab karenge?"}
          />
          <div className={`${PAGE} space-y-8`}>
            <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
              <p className="text-lg">
                {past.length > 0
                  ? "Nothing is on its way right now."
                  : "No orders yet. Your first one will show up here."}
              </p>
              <Link href="/" className="btn btn-primary">
                Find something to eat
              </Link>
            </div>
            {past.length > 0 && <PastBills orders={past} />}
          </div>
        </>
      )}
    </main>
  );
}
