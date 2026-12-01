"use client";

import { useSyncExternalStore } from "react";
import { A11Y_DEFAULTS, A11Y_KEY as KEY, ALLOWED, type A11yPrefs } from "./a11y-shared";

export { A11Y_DEFAULTS, type A11yPrefs } from "./a11y-shared";

function read(): A11yPrefs {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || "{}") as Record<string, unknown>;
    const prefs = { ...A11Y_DEFAULTS };
    for (const k of Object.keys(ALLOWED) as (keyof A11yPrefs)[]) {
      const v = raw[k];
      if ((ALLOWED[k] as unknown[]).includes(v)) (prefs as Record<string, unknown>)[k] = v;
    }
    return prefs;
  } catch {
    // Storage can be blocked (private mode, policies): defaults still work.
    return { ...A11Y_DEFAULTS };
  }
}

/** Only non-default values become attributes, so the stylesheet keys off presence. */
function apply(prefs: A11yPrefs) {
  const root = document.documentElement;
  for (const k of Object.keys(ALLOWED) as (keyof A11yPrefs)[]) {
    if (prefs[k] === A11Y_DEFAULTS[k]) root.removeAttribute(`data-${k}`);
    else root.setAttribute(`data-${k}`, prefs[k]);
  }
}

let current: A11yPrefs | null = null;
const listeners = new Set<() => void>();

function snapshot(): A11yPrefs {
  if (!current) current = read();
  return current;
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  // Another tab changed them: follow along.
  const onStorage = (e: StorageEvent) => {
    if (e.key !== KEY) return;
    current = read();
    apply(current);
    cb();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(cb);
    window.removeEventListener("storage", onStorage);
  };
}

function save(prefs: A11yPrefs) {
  current = prefs;
  try {
    localStorage.setItem(KEY, JSON.stringify(prefs));
  } catch {
    // Applied for this visit even if it cannot be remembered.
  }
  apply(prefs);
  listeners.forEach((l) => l());
}

export function useA11yPrefs() {
  const prefs = useSyncExternalStore(subscribe, snapshot, () => A11Y_DEFAULTS);
  return {
    prefs,
    set: <K extends keyof A11yPrefs>(key: K, value: A11yPrefs[K]) => save({ ...snapshot(), [key]: value }),
    reset: () => save({ ...A11Y_DEFAULTS }),
    isDefault: (Object.keys(A11Y_DEFAULTS) as (keyof A11yPrefs)[]).every((k) => prefs[k] === A11Y_DEFAULTS[k]),
  };
}
