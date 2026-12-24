"use client";

import { DISPLAY_CURRENCIES } from "@/lib/fx";
import { useMarketCurrency } from "@/lib/useMarketCurrency";

const SYMBOLS = { USD: "$", GBP: "£", EUR: "€" } as const;

export default function CurrencyPicker() {
  const { currency, setCurrency } = useMarketCurrency();
  return <select aria-label="Show prices in" className="rar-currency-picker" value={currency}
    onChange={(event) => setCurrency(event.target.value as typeof currency)}>
    {[...DISPLAY_CURRENCIES].reverse().map((code) => <option key={code} value={code}>{SYMBOLS[code]} {code}</option>)}
  </select>;
}
