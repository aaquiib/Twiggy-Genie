"use client";

import { useState } from "react";
import { Icon } from "@/components/icon";

type InputProps = Omit<React.ComponentProps<"input">, "type" | "className">;

export function EmailField(props: InputProps) {
  return (
    <label className="block">
      <span className="font-semibold">Email</span>
      <span className="relative mt-1 block">
        <FieldIcon name="mail" />
        <input
          name="email"
          type="email"
          required
          autoComplete="email"
          className="field field-tall pl-11"
          {...props}
        />
      </span>
    </label>
  );
}

/** A password box with a button to show what was typed. */
export function PasswordField(props: InputProps) {
  const [visible, setVisible] = useState(false);
  return (
    <div>
      <label htmlFor="password" className="font-semibold">
        Password
      </label>
      <div className="relative mt-1">
        <FieldIcon name="lock" />
        <input
          id="password"
          name="password"
          type={visible ? "text" : "password"}
          required
          maxLength={128}
          autoCapitalize="none"
          spellCheck={false}
          data-secret
          className="field field-tall px-11"
          {...props}
        />
        <button
          type="button"
          onClick={() => setVisible(!visible)}
          aria-label={visible ? "Hide what you typed" : "Show what you typed"}
          className="absolute inset-y-0 right-0 grid w-11 place-items-center rounded-r-lg text-ink-soft hover:text-ink"
        >
          <Icon name={visible ? "eye-off" : "eye"} />
        </button>
      </div>
    </div>
  );
}

function FieldIcon({ name }: { name: "mail" | "lock" }) {
  return (
    <span className="pointer-events-none absolute inset-y-0 left-3.5 grid place-items-center text-ink-soft">
      <Icon name={name} />
    </span>
  );
}
