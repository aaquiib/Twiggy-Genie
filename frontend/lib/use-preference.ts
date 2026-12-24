"use client";

import { useState } from "react";

/** State remembered in this browser. Use only where nothing is rendered on the server. */
export function usePreference<T extends string>(name: string, initial: T) {
  const key = `twiggy.${name}`;
  const [value, setValue] = useState<T>(() => (localStorage.getItem(key) as T | null) ?? initial);

  function save(next: T) {
    localStorage.setItem(key, next);
    setValue(next);
  }

  return [value, save] as const;
}
