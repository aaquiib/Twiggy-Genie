"use client";

import { useState } from "react";
import { ProfileFields } from "@/components/account/profile-fields";
import { Backdrop } from "@/components/art/street";
import { Notice } from "@/components/notice";
import { useShop } from "@/components/shop-provider";
import { api } from "@/lib/api";
import { toForm, toProfile } from "@/lib/profile-form";
import type { Profile } from "@/lib/types";

export default function ProfilePage() {
  const { profile, profileError, loadProfile, profileSaved } = useShop();

  return (
    <main className="relative isolate min-h-0 flex-1">
      <Backdrop />
      <div className="absolute inset-0 overflow-y-auto">
        <div className="mx-auto max-w-xl px-4 pt-14 pb-10">
          <h1 className="mb-6 text-3xl">Your profile</h1>
          {profile ? (
            <ProfileEditor profile={profile} onSaved={profileSaved} />
          ) : profileError ? (
            <Notice
              action={
                <button type="button" onClick={loadProfile} className="btn underline">
                  Try again
                </button>
              }
            >
              {profileError}
            </Notice>
          ) : (
            <div role="status" aria-label="Loading your profile" className="space-y-4">
              <div className="skeleton h-20" />
              <div className="skeleton h-11" />
              <div className="skeleton h-32" />
            </div>
          )}
        </div>
      </div>
    </main>
  );
}

interface EditorProps {
  profile: Profile;
  onSaved: (profile: Profile) => void;
}

function ProfileEditor({ profile, onSaved }: EditorProps) {
  const [form, setForm] = useState(() => toForm(profile));
  const [state, setState] = useState<"editing" | "saving" | "saved">("editing");
  const [error, setError] = useState<string | null>(null);

  async function save(event: React.FormEvent) {
    event.preventDefault();
    setState("saving");
    setError(null);
    try {
      const saved = await api.saveProfile(toProfile(form));
      setForm(toForm(saved)); // the server tidies allergies: "milk" comes back as dairy
      setState("saved");
      onSaved(saved);
    } catch (problem) {
      setError((problem as Error).message);
      setState("editing");
    }
  }

  return (
    <form onSubmit={save} className="space-y-9">
      <ProfileFields
        form={form}
        onChange={(next) => {
          setForm(next);
          setState("editing");
        }}
      />
      {error && <Notice>{error}</Notice>}
      <div className="flex items-center gap-4">
        <button type="submit" disabled={state === "saving"} className="btn btn-primary">
          {state === "saving" ? "Saving…" : "Save changes"}
        </button>
        <p role="status" className="font-semibold text-leaf">
          {state === "saved" && "Saved"}
        </p>
      </div>
    </form>
  );
}
