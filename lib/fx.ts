export const DISPLAY_CURRENCIES = ["GBP", "EUR", "USD"] as const;

export type DisplayCurrency = (typeof DISPLAY_CURRENCIES)[number];

export type FxRate = {
  rate_date: string;
  currency: string;
  rate_per_eur: number;
  source_name?: string | null;
  source_url?: string | null;
};

export type MarketSale = {
  sold_date: string | null;
  sale_price: number;
  currency: string;
  grading_company: string | null;
  grade_label: string | null;
};

export type ConvertedSale<T extends MarketSale = MarketSale> = T & {
  converted_price: number;
  display_currency: DisplayCurrency;
  fx_rate_date: string | null;
};

// ECB reference rates are published on working days. A short weekend or
// holiday gap is expected; a months-old rate is not a historical conversion.
export const MAX_RATE_AGE_DAYS = 7;

// The same grade is recorded as both "6" and "6.0" (and "8" / "8.0"), which
// split one comparison group into two and left each short of the three sales a
// chart needs. A purely numeric label is reduced to one spelling, with a whole
// grade written "6.0" as the existing chart labels already expect; anything
// else ("Authentic", "9.5 Gem Mint") is left exactly as recorded.
export function normaliseGradeLabel(label: string | null | undefined) {
  const trimmed = label?.trim() ?? "";
  if (!trimmed || !/^\d+(?:\.\d+)?$/.test(trimmed)) return trimmed;
  const grade = Number(trimmed);
  return Number.isInteger(grade) ? grade.toFixed(1) : String(grade);
}

// Cover variants that sell as their own market without being a separate RAR
// edition (same ISBN and book; e.g. One Piece's gold-foil covers). Read from
// the verified sale's own listing title, so the human-approved listing says it.
export const COVER_VARIANTS: Array<{ label: string; pattern: RegExp }> = [
  { label: "Gold foil", pattern: /\bgold(?:en)?[\s-]*foil(?:ed)?\b/i },
];

export function coverVariant(title: string | null | undefined) {
  return title ? COVER_VARIANTS.find((variant) => variant.pattern.test(title))?.label ?? null : null;
}

export function comparisonGroup(sale: MarketSale & { listing_title?: string | null }) {
  const gradeLabel = normaliseGradeLabel(sale.grade_label);
  const graded = Boolean(sale.grading_company || gradeLabel);
  const gradeText = graded
    ? `Graded${sale.grading_company ? ` · ${sale.grading_company}` : ""}${gradeLabel ? ` ${gradeLabel}` : ""}`
    : "Raw";
  const variant = coverVariant(sale.listing_title);

  // Raw condition belongs to the source listing. Graded results are still a
  // distinct market, and so is a cover variant like gold foil: each splits
  // comparable evidence, like a grade does.
  const grading = variant ? (graded ? `${gradeText} · ${variant}` : variant) : gradeText;
  return { grading, key: variant ? `${gradeText} · ${variant}` : gradeText, graded, variant };
}

function rateForDate(currency: string, soldDate: string, rates: FxRate[]) {
  if (currency === "EUR") return { rate: 1, rateDate: soldDate };

  const matchingRates = rates
    .filter((rate) => rate.currency === currency && rate.rate_date <= soldDate)
    .sort((a, b) => b.rate_date.localeCompare(a.rate_date));
  const match = matchingRates[0];
  if (!match) return null;
  const ageDays = (Date.parse(`${soldDate}T00:00:00Z`) - Date.parse(`${match.rate_date}T00:00:00Z`)) / 86_400_000;
  if (!Number.isFinite(ageDays) || ageDays > MAX_RATE_AGE_DAYS) return null;
  return { rate: Number(match.rate_per_eur), rateDate: match.rate_date };
}

/**
 * ECB daily observations are expressed as units of currency per one euro.
 * Converting through EUR keeps the source amount immutable and lets the page
 * show the same historical sale in any selected display currency.
 */
export function convertSale<T extends MarketSale>(sale: T, displayCurrency: DisplayCurrency, rates: FxRate[]): ConvertedSale<T> | null {
  if (!sale.sold_date || !Number.isFinite(sale.sale_price)) return null;
  if (sale.currency === displayCurrency) {
    return { ...sale, converted_price: sale.sale_price, display_currency: displayCurrency, fx_rate_date: null };
  }
  const source = rateForDate(sale.currency, sale.sold_date, rates);
  const target = rateForDate(displayCurrency, sale.sold_date, rates);
  if (!source || !target || source.rate <= 0 || target.rate <= 0) return null;

  return {
    ...sale,
    converted_price: (sale.sale_price / source.rate) * target.rate,
    display_currency: displayCurrency,
    fx_rate_date: source.rateDate < target.rateDate ? source.rateDate : target.rateDate,
  };
}

export type AmountsByCurrency = Record<DisplayCurrency, number | null>;

/** One sale (or asking price) in every currency a visitor can choose. */
export function amountsByCurrency(sale: MarketSale, rates: FxRate[]): AmountsByCurrency {
  const amount = (currency: DisplayCurrency) => convertSale(sale, currency, rates)?.converted_price ?? null;
  return { GBP: amount("GBP"), EUR: amount("EUR"), USD: amount("USD") };
}

// "$" always means US dollars. The en-US symbols keep the others apart
// (A$1,990.00, CA$40.00): an Australian sale once read as $1,990.
export function formatPrice(value: number, currency: string, maximumFractionDigits = 2) {
  return new Intl.NumberFormat("en-US", { style: "currency", currency, currencyDisplay: "symbol", maximumFractionDigits, minimumFractionDigits: Math.min(2, maximumFractionDigits) }).format(value);
}

export function median(values: number[]) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}
