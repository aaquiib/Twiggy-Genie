"use client";

import { useState } from "react";
import { api } from "@/lib/api";
import type { Order } from "@/lib/types";
import { useOrderStream } from "@/lib/use-order-stream";

export interface LiveOrderProps {
  order: Order;
  onChange: (order: Order) => void;
}

/** Follows an order and can cancel it. */
export function useLiveOrder({ order, onChange }: LiveOrderProps) {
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

  return { reconnecting, cancelling, error, cancel };
}
