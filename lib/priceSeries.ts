import { comparisonGroup, type MarketSale } from "./fx.ts";
import { MIN_COMPARABLE_SALES, type PrintClassification } from "./printClassification.ts";
import { hasUnresolvedGrading } from "./gradingEvidence.ts";

// One chart, several lines — the split rules, kept out of the component.
//
// RAR has always separated evidence correctly and then shown it in separate
// places: raw and graded were separate charts side by side, and first-print
// and later-print sales were behind different tabs. Nothing was ever wrong,
// but comparing a first print against a later printing meant switching tabs
// and holding two y-axes in your head.
//
// So the separation moves from "different charts" to "different lines on one
// chart". That is not a relaxation of the rule: two lines on shared axes are
// still two comparison groups, never pooled, never averaged together, and
// never joined by a single path. What changes is only that you can see them
// at the same time.
//
// The dimensions that split a series, and why each one has to:
//   - printing:  a proven first print, or a later printing. Nothing finer: the
//                sales RAR verifies run from 3rd to 49th printings, so a line
//                per number had one sale each. "Later printing" means "not
//                proven to be a first print"; readers can open each sale.
//   - grading:   a graded copy is a different market from a raw one. A grade
//                is part of the comparison group, not a label on a pooled
//                graded price.

export type SeriesSale = MarketSale & {
  id?: string;
  listing_title?: string | null;
  source_listing_url?: string | null;
  grading_reviewed_at?: string | null;
  print_classification: PrintClassification;
  known_printing_number: number | null;
};

export type PriceSeriesKind = "first_print" | "later_printing";

export type PriceSeries<T extends SeriesSale = SeriesSale> = {
  id: string;
  label: string;
  kind: PriceSeriesKind;
  grading: string;
  graded: boolean;
  sales: T[];
  /** A line is only drawn from MIN_COMPARABLE_SALES or more. Fewer than that
   *  is a couple of data points, and joining them would draw a trend RAR
   *  cannot support — the same bar the single-group chart always applied. */
  chartable: boolean;
};

function printingPart(sale: SeriesSale): { kind: PriceSeriesKind; key: string; label: string } {
  return sale.print_classification === "first_print_proven"
    ? { kind: "first_print", key: "first", label: "First print" }
    : { kind: "later_printing", key: "later", label: "Later printing" };
}

const KIND_ORDER: Record<PriceSeriesKind, number> = { first_print: 0, later_printing: 1 };

/**
 * Splits sales into the lines a chart may draw. Input should already be
 * restricted to verified, confirmed sales for one publication — this decides
 * how they separate, never whether they count.
 */
export function buildPriceSeries<T extends SeriesSale>(sales: T[], minSales = MIN_COMPARABLE_SALES): PriceSeries<T>[] {
  const groups = new Map<string, PriceSeries<T>>();

  for (const sale of sales) {
    if (!sale.sold_date || hasUnresolvedGrading(sale)) continue;
    const printing = printingPart(sale);
    const grading = comparisonGroup(sale);
    const id = `${printing.key}::${grading.key}`;
    const existing = groups.get(id);
    if (existing) {
      existing.sales.push(sale);
      continue;
    }
    groups.set(id, {
      id,
      // The grading half is only appended when there is something to say, so
      // a catalogue with no graded sales reads "First print", not
      // "First print · Raw" on every line.
      label: grading.key === "Raw" ? printing.label : `${printing.label} · ${grading.grading}`,
      kind: printing.kind,
      grading: grading.grading,
      graded: grading.graded,
      sales: [sale],
      chartable: false,
    });
  }

  return [...groups.values()]
    .map((series) => ({
      ...series,
      sales: [...series.sales].sort((left, right) => String(left.sold_date).localeCompare(String(right.sold_date))),
      chartable: series.sales.length >= minSales,
    }))
    .sort((left, right) => {
      if (KIND_ORDER[left.kind] !== KIND_ORDER[right.kind]) return KIND_ORDER[left.kind] - KIND_ORDER[right.kind];
      // Raw before graded within the same printing.
      if (left.graded !== right.graded) return Number(left.graded) - Number(right.graded);
      return left.label.localeCompare(right.label);
    });
}

/** Every group with a plotted sale starts visible. A reader can switch any
 * group off; no group is silently hidden or impossible to switch on. The chart still decides independently whether
 * a group has enough comparable sales for a line. */
export function defaultVisibleSeries<T extends SeriesSale>(series: PriceSeries<T>[]): string[] {
  return series.map((entry) => entry.id);
}

export function mayDrawPriceLine(convertedSaleCount: number) {
  return convertedSaleCount >= MIN_COMPARABLE_SALES;
}

/** A range narrows the dates, not the evidence earned by the whole group.
 * A line still needs two distinct visible dates; one date is shown as a point. */
export function mayDrawPriceRangeLine(groupSaleCount: number, visibleDates: string[]) {
  return mayDrawPriceLine(groupSaleCount) && new Set(visibleDates).size >= 2;
}

// Two channels rather than one palette, because a series differs along two
// independent axes and colour alone would need a slot for every combination:
//
//   colour = which printing        (see --series-N in globals.css)
//   dashes = raw or graded         (graded is dashed, matching the hollow
//                                   graded marker SaleSparkline already uses)
//
// So "First print" and "First print · Graded CGC 9.8" are the same hue in
// solid and dashed, which reads as two views of the same book -- true, and
// far easier to hold than two unrelated colours.
//
// Colour is assigned by meaning, not by position in the list: a first print is
// always slot 0 and a later printing always slot 1.
export const SERIES_COLOUR_COUNT = 6;

export function seriesColourIndex(series: PriceSeries[], id: string) {
  const entry = series.find((candidate) => candidate.id === id);
  if (!entry) return 0;
  return entry.kind === "first_print" ? 0 : 1;
}
