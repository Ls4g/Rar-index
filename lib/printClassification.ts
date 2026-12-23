export type PrintClassification = "first_print_proven" | "known_later_print" | "printing_not_identified";

export const MIN_COMPARABLE_SALES = 3;

// Mirrors the database's price_observations_first_print_needs_proof check
// constraint at the application layer — a first-print claim is never valid
// without a direct proof URL tied to that exact sale. A title claim, a
// Scout lead, or the edition's own name/reputation is never enough.
export function isValidFirstPrintClaim(printingProofUrl: string | null | undefined) {
  return Boolean(printingProofUrl && printingProofUrl.trim());
}

/** RAR shows two print groups. Anything not proven to be a first print is a later printing. */
export function printLabel(classification: PrintClassification) {
  return classification === "first_print_proven" ? "First print" : "Later printing";
}

// The same minimum-comparable-sales rule PriceHistoryChart already applies
// (see components/PriceHistoryChart.tsx), reused here so a print group is never charted or valued with fewer.
export function hasComparableChart<T extends { match_status: string }>(sales: T[], minCount = MIN_COMPARABLE_SALES) {
  return sales.filter((sale) => sale.match_status === "verified_match").length >= minCount;
}
