"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { Header } from "@/components/header";
import { ShopProvider } from "@/components/shop-provider";
import { useToken } from "@/lib/session";

/** Pages that need a login. Without a token, or after any 401, the user goes to the login page. */
export default function ShopLayout({ children }: { children: React.ReactNode }) {
  const token = useToken();
  const router = useRouter();

  useEffect(() => {
    if (token === null) router.replace("/login");
  }, [token, router]);

  if (!token) return <p className="sr-only">Loading</p>;

  return (
    // The key gives a different user a fresh cart and chat.
    <ShopProvider key={token}>
      <div className="flex h-dvh flex-col">
        <Header />
        {children}
      </div>
    </ShopProvider>
  );
}
