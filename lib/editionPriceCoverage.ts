import { convertSale, DISPLAY_CURRENCIES, median, type DisplayCurrency, type FxRate } from "./fx.ts";
import { buildPriceSeries, type SeriesSale } from "./priceSeries.ts";
import { MIN_COMPARABLE_SALES } from "./printClassification.ts";

// Does each edition have a current price, and if not, what is in the way?
//
// This exists because the old queue answered the wrong question. It listed
// 2,945 watched listings across eight filter tabs, 636 of them nominally
// "worth checking", and in two and a half months three had ever been opened by
// a person. A list nobody can finish is not a worklist. Meanwhile the thing
// actually being aimed at -- a current price for each of the 235 editions --
// was not on the screen at all.
//
// So the unit here is the edition, not the listing. There are 235 of them, the
// number only goes up, and an edition that already has a price needs no
// further work. That turns an endless queue into a checklist with an end.
//
// Nothing here decides what counts as evidence. It reads verified sales and
// reports on them. The comparable-group split and the three-sale bar are
// buildPriceSeries and MIN_COMPARABLE_SALES, the same rules the charts use, so
// this page cannot quietly hold a laxer opinion about what a price is.

// "Current" means a price RAR could defend today. 90 days is not arbitrary:
// it is the window a sold-listing search can actually refresh, so an edition
// outside it is a different problem (no recent sales exist to find) from one
// inside it (sales exist and have not been collected). Measured on 19 October
// 2026: 53 of the 54 priced editions had a sale inside 90 days, so the window
// separates the two cases rather than condemning everything.
export const PRICE_CURRENT_WITHIN_DAYS = 90;

export type CoverageEdition = {
  id: string;
  title: string | null;
  series: string | null;
  volume_number: string | number | null;
  language: string | null;
  isbn_13: string | null;
};

/** Why an edition is or is not carrying a price RAR would stand behind. */
export type CoverageState =
  // Enough comparable sales, recent enough to quote.
  | "priced"
  // Enough comparable sales, but the newest is older than the window.
  | "stale"
  // One or two sales: a figure exists but is not a market price.
  | "thin"
  // No verified sales at all.
  | "none";

export type EditionCoverage = {
  edition: CoverageEdition;
  state: CoverageState;
  /** Median of the strongest comparable group, in `currency`. */
  medianPrice: number | null;
  /** The currency the median is quoted in: the group's most-supported one. */
  currency: string | null;
  /** Sales in the strongest comparable group, whatever currency they sold in. */
  comparableSales: number;
  /**
   * How many of those sales the median was actually worked out from. Lower
   * than comparableSales when a sale in another currency had no exchange rate
   * for its date and so could not be converted.
   */
  medianSales: number;
  /** Every currency in the group, most-supported first. */
  currencies: string[];
  /** Every verified sale for the edition, including other groups. */
  totalSales: number;
  latestSaleDate: string | null;
  /** Which comparable group the median came from, for display. */
  groupLabel: string | null;
  /** Listings already queued for this edition that a person has not resolved. */
  waitingToCheck: number;
};

function daysBetween(from: string, to: Date) {
  const timestamp = Date.parse(`${from}T00:00:00.000Z`);
  if (!Number.isFinite(timestamp)) return Number.POSITIVE_INFINITY;
  return (to.getTime() - timestamp) / 86_400_000;
}

/**
 * One edition's price position.
 *
 * `sales` must already be the verified sales for this edition and nothing
 * else: this decides how they group and whether they are current, never
 * whether they were allowed to count.
 */
export function assessEditionCoverage(
  edition: CoverageEdition,
  sales: SeriesSale[],
  waitingToCheck = 0,
  now = new Date(),
  rates: FxRate[] = [],
): EditionCoverage {
  const base: EditionCoverage = {
    edition,
    state: "none",
    medianPrice: null,
    currency: null,
    comparableSales: 0,
    medianSales: 0,
    currencies: [],
    totalSales: sales.length,
    latestSaleDate: null,
    groupLabel: null,
    waitingToCheck,
  };
  if (!sales.length) return base;

  // The same split the charts draw: a first printing and a fifth printing are
  // different markets and must never share a median.
  const series = buildPriceSeries(sales, MIN_COMPARABLE_SALES);
  const strongest = [...series].sort((left, right) => right.sales.length - left.sales.length)[0];
  if (!strongest) return base;

  // Currency no longer splits the group. Until 10 November 2026 only the
  // group's most common currency counted, so an edition with two USD sales and
  // one GBP sale of the same printing and grade had "2 of 3" and no price,
  // while its public chart, which has always drawn the whole group converted
  // to the viewer's currency, showed all three. Measured that day: 45 editions
  // held three or more verified sales and only 36 were priced. Where a book
  // sold says nothing about which book it was, so whether a price exists is
  // decided by the group: same printing class, same raw-or-graded standing.
  const group = strongest.sales;
  const byCurrency = new Map<string, number>();
  for (const sale of group) byCurrency.set(sale.currency, (byCurrency.get(sale.currency) ?? 0) + 1);
  const currencies = [...byCurrency.entries()]
    .sort((left, right) => right[1] - left[1] || left[0].localeCompare(right[0]))
    .map(([code]) => code);
  const currency = currencies[0];

  // The median still has to be one currency, so every sale is converted to the
  // group's most-supported one at the ECB rate for the day it sold, exactly as
  // the chart does. A sale with no rate for its date is left out of the median
  // rather than converted at a guessed rate; it still counts as a sale.
  const quotable = (DISPLAY_CURRENCIES as readonly string[]).includes(currency);
  const amounts = group.flatMap((sale) => {
    if (sale.currency === currency) return [sale.sale_price];
    if (!quotable) return [];
    const converted = convertSale(sale, currency as DisplayCurrency, rates);
    return converted ? [converted.converted_price] : [];
  });

  const latestSaleDate = group
    .map((sale) => sale.sold_date)
    .filter((date): date is string => Boolean(date))
    .sort()
    .at(-1) ?? null;

  const enough = group.length >= MIN_COMPARABLE_SALES;
  const current = latestSaleDate !== null && daysBetween(latestSaleDate, now) <= PRICE_CURRENT_WITHIN_DAYS;

  return {
    ...base,
    state: enough ? (current ? "priced" : "stale") : "thin",
    medianPrice: median(amounts),
    currency,
    comparableSales: group.length,
    medianSales: amounts.length,
    currencies,
    latestSaleDate,
    groupLabel: strongest.label,
  };
}

export type CoverageSummary = {
  total: number;
  priced: number;
  stale: number;
  thin: number;
  none: number;
  /** Listings queued across every edition that nobody has resolved yet. */
  waitingToCheck: number;
};

export function coverageSummary(rows: EditionCoverage[]): CoverageSummary {
  const summary: CoverageSummary = { total: rows.length, priced: 0, stale: 0, thin: 0, none: 0, waitingToCheck: 0 };
  for (const row of rows) {
    summary[row.state] += 1;
    summary.waitingToCheck += row.waitingToCheck;
  }
  return summary;
}

// Closest to a price first. Within the same coverage state, needing one more
// comparable sale outranks needing two, then existing findings outrank a paid
// search. A finished edition sinks to the bottom.
const STATE_ORDER: Record<CoverageState, number> = { thin: 0, none: 1, stale: 2, priced: 3 };

export function sortCoverage(rows: EditionCoverage[]) {
  return [...rows].sort((left, right) => {
    if (left.state !== right.state) return STATE_ORDER[left.state] - STATE_ORDER[right.state];
    if (left.state === "thin" && left.comparableSales !== right.comparableSales) {
      return right.comparableSales - left.comparableSales;
    }
    if (left.waitingToCheck !== right.waitingToCheck) return right.waitingToCheck - left.waitingToCheck;
    // A tiebreak that cannot shift between requests, so paging stays stable.
    const label = `${left.edition.series ?? ""}`.localeCompare(`${right.edition.series ?? ""}`);
    if (label) return label;
    const volume = Number(left.edition.volume_number ?? 0) - Number(right.edition.volume_number ?? 0);
    if (volume) return volume;
    return left.edition.id.localeCompare(right.edition.id);
  });
}

export const COVERAGE_STATE_LABEL: Record<CoverageState, string> = {
  priced: "Priced",
  stale: "Out of date",
  thin: "Not enough sales",
  none: "No sales yet",
};

export function coverageStateHelp(row: EditionCoverage): string {
  switch (row.state) {
    case "priced":
      return `${row.comparableSales} comparable sales, newest ${row.latestSaleDate}.`;
    case "stale":
      return `${row.comparableSales} comparable sales, but the newest is ${row.latestSaleDate}. Run a search to refresh it.`;
    case "thin":
      return `${row.comparableSales} of ${MIN_COMPARABLE_SALES} sales needed. ${row.waitingToCheck ? `${row.waitingToCheck} listing${row.waitingToCheck === 1 ? "" : "s"} waiting for you.` : "Run a search to find more."}`;
    case "none":
      return row.waitingToCheck
        ? `${row.waitingToCheck} listing${row.waitingToCheck === 1 ? "" : "s"} waiting for you.`
        : "Run a search to find sales.";
  }
}

/** Additional verified sales in one comparable group before its first price. */
export function comparableSalesNeeded(row: EditionCoverage) {
  return Math.max(0, MIN_COMPARABLE_SALES - row.comparableSales);
}

export function seriesKey(value: string | null | undefined) {
  return (value ?? "").trim().toLocaleLowerCase();
}

export type SeriesOption = { key: string; label: string; total: number; priced: number };

/**
 * The series list for the page's filter, with its counts.
 *
 * Grouped case-insensitively on purpose. The catalogue holds both "One Piece"
 * and "ONE PIECE", and both spellings of "Spy x Family". A filter treating
 * those as separate series would quietly hide 2 of the 28 One Piece volumes
 * from someone who picked the obvious entry -- the worst kind of bug, because
 * the page would look complete. The duplicates stay visible in the catalogue
 * to be fixed there rather than papered over here.
 *
 * Built from rows already loaded rather than its own query, so the counts in
 * the dropdown cannot disagree with the list underneath it.
 */
export function buildSeriesOptions(rows: EditionCoverage[]): SeriesOption[] {
  const groups = new Map<string, { labels: Map<string, number>; total: number; priced: number }>();
  for (const row of rows) {
    const key = seriesKey(row.edition.series);
    if (!key) continue;
    const group = groups.get(key) ?? { labels: new Map<string, number>(), total: 0, priced: 0 };
    const label = (row.edition.series ?? "").trim();
    group.labels.set(label, (group.labels.get(label) ?? 0) + 1);
    group.total += 1;
    if (row.state === "priced") group.priced += 1;
    groups.set(key, group);
  }
  return [...groups.entries()]
    .map(([key, group]) => ({
      key,
      // Whichever spelling the catalogue uses most often, so the dropdown reads
      // the way a person expects rather than showing a stray shouty variant.
      // Ties break alphabetically, so the label cannot change between requests.
      label: [...group.labels.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0][0],
      total: group.total,
      priced: group.priced,
    }))
    .sort((left, right) => left.label.localeCompare(right.label));
}

export type CoverageSeriesGroup = {
  key: string;
  label: string;
  rows: EditionCoverage[];
  priced: number;
  needsWork: number;
  findings: number;
  languages: string[];
};

function volumeSortValue(value: string | number | null | undefined) {
  const number = Number(String(value ?? "").trim());
  return Number.isFinite(number) && String(value ?? "").trim() !== "" ? number : Number.POSITIVE_INFINITY;
}

/**
 * Editions grouped by series for the collapsed /price-coverage list: one
 * section per series instead of 400+ full-height rows. Editions with no
 * series each sit under their own title. Groups with findings to review come
 * first (they are a decision away from a price and cost nothing), then A-Z;
 * volumes run by language, then volume number.
 */
export function groupCoverageBySeries(rows: EditionCoverage[], labels: Map<string, string>): CoverageSeriesGroup[] {
  const groups = new Map<string, CoverageSeriesGroup>();
  for (const row of rows) {
    const key = seriesKey(row.edition.series) || `title:${(row.edition.title ?? row.edition.id).trim().toLocaleLowerCase()}`;
    const group = groups.get(key) ?? {
      key,
      label: labels.get(key) ?? (row.edition.series ?? row.edition.title ?? "Untitled").trim(),
      rows: [], priced: 0, needsWork: 0, findings: 0, languages: [],
    };
    group.rows.push(row);
    if (row.state === "priced") group.priced += 1; else group.needsWork += 1;
    group.findings += row.waitingToCheck;
    const language = (row.edition.language ?? "").trim();
    if (language && !group.languages.includes(language)) group.languages.push(language);
    groups.set(key, group);
  }
  for (const group of groups.values()) {
    group.languages.sort();
    group.rows.sort((left, right) =>
      (left.edition.language ?? "").localeCompare(right.edition.language ?? "")
      || volumeSortValue(left.edition.volume_number) - volumeSortValue(right.edition.volume_number)
      || (left.edition.title ?? "").localeCompare(right.edition.title ?? ""));
  }
  return [...groups.values()].sort((left, right) =>
    Number(right.findings > 0) - Number(left.findings > 0) || left.label.localeCompare(right.label));
}
