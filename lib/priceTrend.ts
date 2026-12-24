// The smooth line on an edition's price chart (10 Dec 2026, modelled on the
// Missprint price-history card). It is drawn through a TREND, not through
// every sale: each sale's trend value is the median of that sale and its
// neighbours on either side (two at the ends). One outlier -- a £16 copy
// between two £5 ones -- then bends the line instead of spiking it. The sales
// themselves are still drawn as dots and are what the pointer inspects, so
// every figure a reader can click is a real, verified sale.

export type TrendPoint = { x: number; y: number };

function median(values: number[]) {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

/** Centred rolling median of three, in date order. Ends use their one neighbour. */
export function trendValues(prices: number[]): number[] {
  if (prices.length < 3) return [...prices];
  return prices.map((_, index) => median(prices.slice(Math.max(0, index - 1), Math.min(prices.length, index + 2))));
}

/**
 * An SVG path through the points using monotone cubic interpolation
 * (Fritsch-Carlson). The curve never overshoots: between two points it stays
 * between their values, so the smoothing cannot invent a peak or a dip that no
 * trend value has.
 */
export function monotonePath(points: TrendPoint[]): string {
  if (!points.length) return "";
  return `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}${monotoneSegments(points).map((segment) => ` ${segment}`).join("")}`;
}

/** The same curve as one "C …" piece per pair of neighbouring points. */
export function monotoneSegments(points: TrendPoint[]): string[] {
  if (points.length < 2) return [];
  const n = points.length;
  const dx: number[] = [];
  const slope: number[] = [];
  for (let i = 0; i < n - 1; i += 1) {
    dx[i] = points[i + 1].x - points[i].x;
    slope[i] = dx[i] === 0 ? 0 : (points[i + 1].y - points[i].y) / dx[i];
  }
  const tangent: number[] = new Array(n);
  tangent[0] = slope[0];
  tangent[n - 1] = slope[n - 2];
  for (let i = 1; i < n - 1; i += 1) {
    tangent[i] = slope[i - 1] * slope[i] <= 0 ? 0 : (slope[i - 1] + slope[i]) / 2;
  }
  for (let i = 0; i < n - 1; i += 1) {
    if (slope[i] === 0) { tangent[i] = 0; tangent[i + 1] = 0; continue; }
    const a = tangent[i] / slope[i];
    const b = tangent[i + 1] / slope[i];
    const h = a * a + b * b;
    if (h > 9) {
      const t = 3 / Math.sqrt(h);
      tangent[i] = t * a * slope[i];
      tangent[i + 1] = t * b * slope[i];
    }
  }
  const segments: string[] = [];
  for (let i = 0; i < n - 1; i += 1) {
    const third = dx[i] / 3;
    const c1x = points[i].x + third;
    const c1y = points[i].y + tangent[i] * third;
    const c2x = points[i + 1].x - third;
    const c2y = points[i + 1].y - tangent[i + 1] * third;
    segments.push(`C ${c1x.toFixed(1)} ${c1y.toFixed(1)} ${c2x.toFixed(1)} ${c2y.toFixed(1)} ${points[i + 1].x.toFixed(1)} ${points[i + 1].y.toFixed(1)}`);
  }
  return segments;
}

// Below this many sales the price at either end rests on one or two copies, so
// a "trend" and its percentage would be noise: 7 One Piece vol. 1 sales between
// £222 and £1,067 once read as "-51%". Small groups get their median instead.
export const MIN_SALES_FOR_TREND = 10;

/** The one price to lead with. `dateValues` are in date order, one per date. */
export function headlinePrice(salePrices: number[], dateValues: number[]): { value: number; change: number | null; isTrend: boolean } | null {
  if (!salePrices.length) return null;
  if (salePrices.length < MIN_SALES_FOR_TREND) return { value: median(salePrices), change: null, isTrend: false };
  const trend = trendValues(dateValues);
  return { value: trend[trend.length - 1], change: trendChange(trend), isTrend: true };
}

/** Percentage change from the first to the last trend value, or null when it cannot be stated. */
export function trendChange(values: number[]): number | null {
  if (values.length < 2) return null;
  const first = values[0];
  const last = values[values.length - 1];
  if (!(first > 0)) return null;
  return (last - first) / first * 100;
}

/**
 * The few points worth labelling on the trend line: where it turns (a peak or
 * a trough), so a reader sees "rose to £8.30, fell back to £4.20" without a
 * dot for every sale. A turn counts only when the trend moved at least
 * `minChange` (default 10%) since the last labelled point. The start is
 * always included; the end has its own label on the chart.
 */
export function trendMilestones(values: number[], minChange = 0.1, maxCount = 4): number[] {
  if (values.length < 3) return values.length ? [0] : [];
  // Collapse runs of equal values to their middle index, so a plateau is one point.
  const runs: Array<{ index: number; value: number }> = [];
  let start = 0;
  for (let i = 1; i <= values.length; i += 1) {
    if (i === values.length || values[i] !== values[start]) {
      runs.push({ index: Math.floor((start + i - 1) / 2), value: values[start] });
      start = i;
    }
  }
  const kept: number[] = [0];
  let last = values[0];
  for (let i = 1; i < runs.length - 1; i += 1) {
    const turn = (runs[i].value - runs[i - 1].value) * (runs[i + 1].value - runs[i].value) < 0;
    if (turn && last > 0 && Math.abs(runs[i].value - last) / last >= minChange) {
      kept.push(runs[i].index);
      last = runs[i].value;
    }
  }
  return kept.slice(0, maxCount);
}
