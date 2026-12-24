"use client";

import Link from "next/link";
import { useState } from "react";
import { AuthFrame } from "@/components/account/auth-frame";
import { EmailField, PasswordField } from "@/components/account/credentials";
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
      <h1 className="text-center text-4xl font-extrabold [font-stretch:90%]">
        Create your account
      </h1>
      <p className="mt-2 text-center">
        Already have one?{" "}
        <Link href="/login" className="font-semibold underline underline-offset-4">
          Log in
        </Link>
      </p>
      <form
        onSubmit={signUp}
        aria-label="Create your account"
        className="mt-6 space-y-9 border-t-2 border-dashed border-line pt-6"
      >
        <section className="space-y-4">
          <EmailField value={email} onChange={(event) => setEmail(event.target.value)} />
          <div>
            <PasswordField
              minLength={8}
              autoComplete="new-password"
              aria-describedby="password-hint"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />
            <p id="password-hint" className="mt-1 text-sm text-ink-soft">
              At least 8 characters
            </p>
          </div>
        </section>
        <ProfileFields form={form} onChange={setForm} />
        {error && <Notice>{error}</Notice>}
        <button type="submit" disabled={busy} className="btn btn-order w-full">
          {busy ? "Creating your account…" : "Create account"}
        </button>
      </form>
    </AuthFrame>
  );
}
