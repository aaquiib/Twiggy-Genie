"use client";

import Link from "next/link";
import { useState } from "react";
import { AuthFrame } from "@/components/account/auth-frame";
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
      <h1 className="text-3xl">Log in</h1>
      {sessionExpired() && !error && (
        <p role="status" className="mt-3 rounded-lg bg-turmeric-soft px-3 py-2">
          Your session ended. Log in again to continue.
        </p>
      )}
      <form onSubmit={logIn} className="mt-6 space-y-4">
        <label className="block">
          <span className="font-semibold">Email</span>
          <input name="email" type="email" required autoComplete="email" className="field mt-1 block" />
        </label>
        <label className="block">
          <span className="font-semibold">Password</span>
          <input
            name="password"
            type="password"
            required
            maxLength={128}
            autoComplete="current-password"
            className="field mt-1 block"
          />
        </label>
        {error && <Notice>{error}</Notice>}
        <button type="submit" disabled={busy} className="btn btn-primary w-full">
          {busy ? "Logging in…" : "Log in"}
        </button>
      </form>
      <p className="mt-6">
        New here?{" "}
        <Link href="/signup" className="font-semibold underline underline-offset-4">
          Create an account
        </Link>
      </p>
    </AuthFrame>
  );
}
