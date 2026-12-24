"use client";

import Link from "next/link";
import { useState } from "react";
import { AuthFrame } from "@/components/account/auth-frame";
import { ProfileFields } from "@/components/account/profile-fields";
import { Notice } from "@/components/notice";
import { api } from "@/lib/api";
import { emptyProfileForm, toProfile } from "@/lib/profile-form";
import { signIn } from "@/lib/session";

export default function SignupPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [form, setForm] = useState(emptyProfileForm);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function signUp(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const { token } = await api.signUp(email, password, toProfile(form));
      signIn(token); // AuthFrame then opens the chat
    } catch (problem) {
      setError((problem as Error).message);
      setBusy(false);
    }
  }

  return (
    <AuthFrame>
      <h1 className="text-3xl">Create your account</h1>
      <p className="mt-2">
        Already have one?{" "}
        <Link href="/login" className="font-semibold underline underline-offset-4">
          Log in
        </Link>
      </p>
      <form onSubmit={signUp} className="mt-6 space-y-9">
        <section className="space-y-4">
          <label className="block">
            <span className="font-semibold">Email</span>
            <input
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              className="field mt-1 block"
            />
          </label>
          <label className="block">
            <span className="font-semibold">Password</span>
            <input
              type="password"
              required
              minLength={8}
              maxLength={128}
              autoComplete="new-password"
              aria-describedby="password-hint"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className="field mt-1 block"
            />
            <span id="password-hint" className="text-sm text-ink-soft">
              At least 8 characters
            </span>
          </label>
        </section>
        <ProfileFields form={form} onChange={setForm} />
        {error && <Notice>{error}</Notice>}
        <button type="submit" disabled={busy} className="btn btn-primary w-full">
          {busy ? "Creating your account…" : "Create account"}
        </button>
      </form>
    </AuthFrame>
  );
}
