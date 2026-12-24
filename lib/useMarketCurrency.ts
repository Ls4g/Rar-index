"use client";

import { useSyncExternalStore } from "react";
import { DISPLAY_CURRENCIES, type DisplayCurrency } from "@/lib/fx";

// One display currency for the whole site: US dollars until the visitor picks
// another, then their choice on every page and every later visit.
export const DEFAULT_CURRENCY: DisplayCurrency = "USD";
const STORAGE_KEY = "rar-currency";
const listeners = new Set<() => void>();
let chosen: DisplayCurrency | null = null; // used when storage is unavailable

function isCurrency(value: unknown): value is DisplayCurrency {
  return DISPLAY_CURRENCIES.includes(value as DisplayCurrency);
}

function read(): DisplayCurrency {
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (isCurrency(saved)) return saved;
  } catch { /* private browsing: fall through to this visit's choice */ }
  return chosen ?? DEFAULT_CURRENCY;
}

function subscribe(onChange: () => void) {
  listeners.add(onChange);
  window.addEventListener("storage", onChange); // another tab changed it
  return () => { listeners.delete(onChange); window.removeEventListener("storage", onChange); };
}

function setCurrency(currency: DisplayCurrency) {
  chosen = currency;
  try { window.localStorage.setItem(STORAGE_KEY, currency); } catch { /* kept for this visit */ }
  listeners.forEach((notify) => notify());
}

export function useMarketCurrency() {
  const currency = useSyncExternalStore(subscribe, read, () => DEFAULT_CURRENCY);
  return { currency, setCurrency };
}
