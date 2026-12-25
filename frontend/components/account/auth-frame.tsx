"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Backdrop } from "@/components/art/street";
import { useToken } from "@/lib/session";
import { MoodScene, type Focus } from "./mood-scene";

/** The login and sign-up layout. Anyone already logged in goes straight to the chat. */
export function AuthFrame({ children }: { children: React.ReactNode }) {
  const token = useToken();
  const router = useRouter();
  const [focus, setFocus] = useState<Focus>("none");

  useEffect(() => {
    if (token) router.replace("/");
  }, [token, router]);

  return (
    <div className="min-h-dvh bg-cream lg:grid lg:grid-cols-[minmax(0,1fr)_clamp(22rem,28vw,27rem)]">
      <MoodScene focus={focus} />
      <main
        onFocus={(event) => setFocus(focusOf(event.target))}
        onBlur={() => setFocus("none")}
        className="relative flex flex-col justify-center px-4 py-10 sm:px-10 lg:px-5"
      >
        <Backdrop />
        <OrderSlip>{children}</OrderSlip>
      </main>
    </div>
  );
}

function focusOf(element: Element): Focus {
  if (!element.matches("input, select, textarea")) return "none";
  return element.matches("[data-secret]") ? "password" : "field";
}

/** A paper slip held by a clip, torn off at the bottom like the bills. */
function OrderSlip({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative mx-auto w-full max-w-md">
      <div className="bill-shadow">
        <div className="bill px-6 pt-12 pb-11 sm:px-9 lg:px-6">{children}</div>
      </div>
      <svg
        viewBox="0 0 120 56"
        aria-hidden="true"
        className="absolute -top-6 left-1/2 w-28 -translate-x-1/2"
      >
        <path d="M42 26 C42 2 78 2 78 26" stroke="#8ea39b" strokeWidth="7" fill="none" />
        <rect x="10" y="22" width="100" height="26" rx="8" fill="#b3261a" />
        <path d="M10 38 H110 V40 A8 8 0 0 1 102 48 H18 A8 8 0 0 1 10 40 Z" fill="#8f1f14" />
        <path d="M22 29 H58" stroke="#e2614c" strokeWidth="4" strokeLinecap="round" />
      </svg>
    </div>
  );
}
