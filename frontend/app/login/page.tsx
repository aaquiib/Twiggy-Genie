"use client";

import Link from "next/link";
import { useState } from "react";
import { AuthFrame } from "@/components/account/auth-frame";
import { EmailField, PasswordField } from "@/components/account/credentials";
import { Notice } from "@/components/notice";
import { api } from "@/lib/api";
import { DEMO_ACCOUNTS, DEMO_PASSWORD } from "@/lib/demo";
import { sessionExpired, signIn } from "@/lib/session";

export default function LoginPage() {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function logIn(email: string, password: string) {
    setBusy(true);
    setError(null);
    try {
      const { token } = await api.logIn(email, password);
      signIn(token); // AuthFrame then opens the chat
    } catch (problem) {
      setError((problem as Error).message);
      setBusy(false);
    }
  }

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    void logIn(String(data.get("email")), String(data.get("password")));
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
        onSubmit={submit}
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
      <DemoLogin busy={busy} onLogIn={logIn} />
      <p className="mt-5 text-center">
        New here?{" "}
        <Link href="/signup" className="font-semibold underline underline-offset-4">
          Create an account
        </Link>
      </p>
    </AuthFrame>
  );
}

interface DemoLoginProps {
  busy: boolean;
  onLogIn: (email: string, password: string) => Promise<void>;
}

/** The details are shown as well as used, so they can also be typed in or copied. */
function DemoLogin({ busy, onLogIn }: DemoLoginProps) {
  const [{ email }] = DEMO_ACCOUNTS;
  return (
    <section aria-labelledby="demo-title" className="mt-5 rounded-xl bg-turmeric-soft px-4 py-3">
      <h2 id="demo-title" className="text-lg">
        Just looking?
      </h2>
      <dl className="mt-1.5 grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 leading-snug max-[359px]:grid-cols-1">
        <dt className="text-ink-soft">Email</dt>
        <dd className="font-semibold break-words select-all">{email}</dd>
        <dt className="text-ink-soft">Password</dt>
        <dd className="font-semibold break-words select-all">{DEMO_PASSWORD}</dd>
      </dl>
      <button
        type="button"
        disabled={busy}
        onClick={() => void onLogIn(email, DEMO_PASSWORD)}
        className="btn btn-primary mt-3 w-full"
      >
        Log in with the demo account
      </button>
    </section>
  );
}
