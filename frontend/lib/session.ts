// The login token and current conversation, kept in localStorage so they survive a reload.

import { useSyncExternalStore } from "react";

const TOKEN_KEY = "twiggy.token";
const CONVERSATION_KEY = "twiggy.conversation";
const listeners = new Set<() => void>();
let expired = false;

export function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function signIn(token: string): void {
  expired = false;
  localStorage.setItem(TOKEN_KEY, token);
  notify();
}

export function signOut(reason: "chosen" | "expired" = "chosen"): void {
  expired = reason === "expired";
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(CONVERSATION_KEY);
  notify();
}

/** True if the server, not the user, ended the last session. */
export function sessionExpired(): boolean {
  return expired;
}

export function getConversationId(): string | null {
  return localStorage.getItem(CONVERSATION_KEY);
}

export function setConversationId(id: string | null): void {
  if (id) localStorage.setItem(CONVERSATION_KEY, id);
  else localStorage.removeItem(CONVERSATION_KEY);
}

/** The token, null when logged out, or undefined on the server where it cannot be known. */
export function useToken(): string | null | undefined {
  return useSyncExternalStore<string | null | undefined>(subscribe, getToken, () => undefined);
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  window.addEventListener("storage", listener); // a login or logout in another tab
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

function notify(): void {
  listeners.forEach((listener) => listener());
}
