// Standalone sanity-check for the publication print-classification model.
// Run with:
//   node --experimental-strip-types scripts/test-print-classification.mjs
//
// Imports the real shipped logic directly — lib/printClassification.ts (the
// grouping/validation rules components/PublicationPrintTabs.tsx actually
// uses) and comparisonGroup() from lib/fx.ts (the same raw/graded split
// MarketValuePanel and PriceHistoryChart already use). No rule here is
// duplicated; this only asserts the real functions behave per AGENTS.md's
// evidence rules.
//
// What this script does NOT cover, because it isn't pure-function logic:
// publication/print-run redirects, and English/Japanese publications never
// merging, are query- and route-level behaviour verified live against the
// real Supabase project instead (see the session's verification notes).

import { isValidFirstPrintClaim, printLabel, hasComparableChart, MIN_COMPARABLE_SALES } from "../lib/printClassification.ts";
import { comparisonGroup } from "../lib/fx.ts";

let failures = 0;
function assert(condition, message) {
  if (!condition) {
    failures += 1;
    console.error(`FAIL: ${message}`);
  } else {
    console.log(`ok: ${message}`);
  }
}

// --- 1. No first-print classification without proof ------------------------
assert(isValidFirstPrintClaim("https://i.ebayimg.com/example.jpg") === true, "a real proof URL is a valid first-print claim");
assert(isValidFirstPrintClaim(null) === false, "no proof URL is never a valid first-print claim");
assert(isValidFirstPrintClaim("") === false, "an empty proof URL is never a valid first-print claim");
assert(isValidFirstPrintClaim("   ") === false, "a whitespace-only proof URL is never a valid first-print claim");

// --- 2. Classification splitting is exhaustive and exclusive ----------------
const sampleSales = [
  { id: "a", print_classification: "first_print_proven", match_status: "verified_match", known_printing_number: 1 },
  { id: "b", print_classification: "first_print_proven", match_status: "verified_match", known_printing_number: 1 },
  { id: "c", print_classification: "known_later_print", match_status: "verified_match", known_printing_number: 3 },
  { id: "d", print_classification: "known_later_print", match_status: "verified_match", known_printing_number: 3 },
  { id: "e", print_classification: "known_later_print", match_status: "verified_match", known_printing_number: 5 },
  { id: "f", print_classification: "printing_not_identified", match_status: "verified_match", known_printing_number: null },
  { id: "g", print_classification: "printing_not_identified", match_status: "needs_review", known_printing_number: null },
];
// --- 2-3. Two public groups: proven first prints, and everything else --------
assert(sampleSales.filter((sale) => printLabel(sale.print_classification) === "First print").length === 2, "only proven first prints are called first prints");
assert(sampleSales.filter((sale) => printLabel(sale.print_classification) === "Later printing").length === 5, "known and unproven copies are both later printings");
const later = sampleSales.filter((sale) => printLabel(sale.print_classification) === "Later printing");
assert(hasComparableChart(later) === true, "later printings chart together once three are verified");
assert(hasComparableChart(later.slice(0, 2)) === false, `${MIN_COMPARABLE_SALES} sales are still needed`);
assert(hasComparableChart([...later.slice(0, 2), { id: "pending", match_status: "needs_review" }]) === false, "a needs_review sale never counts toward the minimum");

// --- 4. Raw and graded stay separate even within one printing group ---------
const mixedPrintingGroup = [
  { sold_date: "2026-01-01", sale_price: 100, currency: "USD", grading_company: null, grade_label: null },
  { sold_date: "2026-01-02", sale_price: 500, currency: "USD", grading_company: "CGC", grade_label: "9.8" },
];
const rawGroupKey = comparisonGroup(mixedPrintingGroup[0]).key;
const gradedGroupKey = comparisonGroup(mixedPrintingGroup[1]).key;
assert(rawGroupKey !== gradedGroupKey, "a raw sale and a graded sale in the same known-printing-number group still land in different comparison groups");
assert(rawGroupKey === "Raw", "an ungraded sale's comparison group is Raw");
assert(gradedGroupKey.startsWith("Graded"), "a graded sale's comparison group is labelled Graded");

if (failures > 0) {
  console.error(`\n${failures} assertion(s) failed.`);
  process.exit(1);
}
console.log("\nAll print-classification assertions passed.");
