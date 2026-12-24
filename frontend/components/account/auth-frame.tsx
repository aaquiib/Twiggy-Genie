"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { Logo, Sprig } from "@/components/logo";
import { useToken } from "@/lib/session";

/** The login and sign-up layout. Anyone already logged in goes straight to the chat. */
export function AuthFrame({ children }: { children: React.ReactNode }) {
  const token = useToken();
  const router = useRouter();

  useEffect(() => {
    if (token) router.replace("/");
  }, [token, router]);

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      <header className="relative overflow-hidden bg-turmeric px-5 py-6 sm:px-10 lg:sticky lg:top-0 lg:flex lg:h-dvh lg:flex-col lg:py-10">
        <Sprig className="absolute -right-10 -bottom-16 size-60 rotate-12 text-turmeric-deep/45 lg:-right-24 lg:-bottom-24 lg:size-[34rem]" />
        <div className="relative">
          <Logo />
        </div>
        <div className="relative mt-6 max-w-md lg:mt-[16vh]">
          <p className="font-display text-3xl leading-[1.05] font-extrabold [font-stretch:85%] sm:text-4xl lg:text-6xl">
            Say what you feel like eating.
          </p>
          <p className="mt-3 max-w-sm text-lg leading-snug">
            Genie finds it, checks it against your diet, allergies and budget, and orders only after
            you say yes.
          </p>
        </div>
      </header>
      <main className="mx-auto w-full max-w-xl px-5 py-8 sm:px-10 lg:py-16">{children}</main>
    </div>
  );
}
