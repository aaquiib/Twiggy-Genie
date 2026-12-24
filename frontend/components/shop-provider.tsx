"use client";

import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { api } from "@/lib/api";
import type { Profile } from "@/lib/types";
import { useCart } from "@/lib/use-cart";
import { useChat } from "@/lib/use-chat";

function useShopState() {
  const cart = useCart();
  const chat = useChat({ onCart: cart.replace, refreshCart: cart.refresh });
  const [profile, setProfile] = useState<Profile | null>(null);
  const [profileError, setProfileError] = useState<string | null>(null);

  const loadProfile = useCallback(() => {
    api.getProfile().then(
      (loaded) => {
        setProfile(loaded);
        setProfileError(null);
      },
      (problem: Error) => setProfileError(problem.message),
    );
  }, []);
  useEffect(loadProfile, [loadProfile]);

  /** A new address changes delivery times and makes old previews invalid. */
  function profileSaved(saved: Profile) {
    setProfile(saved);
    chat.addressChanged();
    void cart.refresh();
  }

  return { cart, chat, profile, profileError, loadProfile, profileSaved };
}

const ShopContext = createContext<ReturnType<typeof useShopState> | null>(null);

/** Holds the cart, chat and profile, so they stay in place while moving between pages. */
export function ShopProvider({ children }: { children: React.ReactNode }) {
  return <ShopContext value={useShopState()}>{children}</ShopContext>;
}

export function useShop() {
  const shop = useContext(ShopContext);
  if (!shop) throw new Error("useShop needs a ShopProvider above it");
  return shop;
}
