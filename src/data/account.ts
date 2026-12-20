import { useSyncExternalStore } from "react";

/*
 * Demo sign-in. There is no account server yet, so any email and a password
 * of 8+ characters signs in, and only the name and email are kept (in this
 * browser's localStorage). The password is never stored.
 * Swap signIn/signOut for the real auth provider when it exists.
 */
export interface Account {
  name: string;
  email: string;
}

const KEY = "jeevus.account";
const listeners = new Set<() => void>();

function read(): Account | null {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as Account) : null;
  } catch {
    return null;
  }
}

let current = read();

function emit() {
  current = read();
  listeners.forEach((l) => l());
}

window.addEventListener("storage", (e) => {
  if (e.key === KEY) emit();
});

export function signIn(account: Account) {
  localStorage.setItem(KEY, JSON.stringify(account));
  emit();
}

export function signOut() {
  localStorage.removeItem(KEY);
  emit();
}

export function useAccount(): Account | null {
  return useSyncExternalStore(
    (l) => (listeners.add(l), () => listeners.delete(l)),
    () => current,
  );
}
