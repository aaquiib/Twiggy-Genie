"use client";

import { useCallback, useEffect, useState } from "react";
import { api, ApiError } from "./api";
import type { Cart } from "./types";

export function useCart() {
  const [cart, setCart] = useState<Cart | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [savingDish, setSavingDish] = useState<string | null>(null);

  /** Replace the cart with a newer one from the server. */
  const replace = useCallback((next: Cart) => {
    setCart(next);
    setError(null);
  }, []);

  const refresh = useCallback(
    () => api.getCart().then(replace, (problem: ApiError) => setError(problem.message)),
    [replace],
  );

  useEffect(() => {
    void refresh();
  }, [refresh]);

  async function setQuantity(dishId: string, quantity: number) {
    if (savingDish) return;
    setSavingDish(dishId);
    try {
      replace(await api.setQuantity(dishId, quantity));
    } catch (problem) {
      if (problem instanceof ApiError && problem.code === "NOT_IN_CART") await refresh();
      else setError((problem as Error).message);
    } finally {
      setSavingDish(null);
    }
  }

  return { cart, error, savingDish, replace, refresh, setQuantity };
}
