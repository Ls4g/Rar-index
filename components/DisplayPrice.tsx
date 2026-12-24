"use client";

import { formatPrice, type AmountsByCurrency } from "@/lib/fx";
import { useMarketCurrency } from "@/lib/useMarketCurrency";

/** A price in the visitor's currency. The amount it was really listed or sold
 *  at shows on hover, and is used when there is no exchange rate for the date. */
export default function DisplayPrice({ amounts, value, currency: original, approximate = false }: { amounts: AmountsByCurrency; value: number; currency: string; approximate?: boolean }) {
  const { currency } = useMarketCurrency();
  const converted = amounts[currency];
  if (converted === null || original === currency) return <>{formatPrice(value, original)}</>;
  return <span title={`Originally ${formatPrice(value, original)}`}>{approximate ? "≈ " : ""}{formatPrice(converted, currency)}</span>;
}
