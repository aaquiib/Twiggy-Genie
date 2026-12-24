"use client";

import Link from "next/link";
import { useState } from "react";
import { AuthFrame } from "@/components/account/auth-frame";
import { EmailField, PasswordField } from "@/components/account/credentials";
import { Notice } from "@/components/notice";
import { api } from "@/lib/api";
import { sessionExpired, signIn } from "@/lib/session";

export default function LoginPage() {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function logIn(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setBusy(true);
    setError(null);
    try {
      const { token } = await api.logIn(String(data.get("email")), String(data.get("password")));
      signIn(token); // AuthFrame then opens the chat
    } catch (problem) {
      setError((problem as Error).message);
      setBusy(false);
    }
  }

  return (
    <AuthFrame>
      <h1 className="text-center text-4xl font-extrabold [font-stretch:90%]">
        Mood batao, khana pao
      </h1>
      <p className="mt-2 text-center leading-snug text-balance text-ink-soft">
        Log in and Genie finds food for your mood, diet and budget.
      </p>
      {sessionExpired() && !error && (
        <p role="status" className="mt-4 rounded-lg bg-turmeric-soft px-3 py-2">
          Your session ended. Log in again to continue.
        </p>
      )}
      <form
        onSubmit={logIn}
        aria-label="Log in"
        className="mt-6 space-y-4 border-t-2 border-dashed border-line pt-6"
      >
        <EmailField />
        <PasswordField autoComplete="current-password" />
        {error && <Notice>{error}</Notice>}
        <button type="submit" disabled={busy} className="btn btn-order mt-6 w-full">
          {busy ? "Logging in…" : "Log in"}
        </button>
      </form>
      <p className="mt-6 text-center">
        New here?{" "}
        <Link href="/signup" className="font-semibold underline underline-offset-4">
          Create an account
        </Link>
      </p>
    </AuthFrame>
  );
}
