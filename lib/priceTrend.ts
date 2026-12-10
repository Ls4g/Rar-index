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
  if (points.length === 1) return `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`;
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
  let path = `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`;
  for (let i = 0; i < n - 1; i += 1) {
    const third = dx[i] / 3;
    const c1x = points[i].x + third;
    const c1y = points[i].y + tangent[i] * third;
    const c2x = points[i + 1].x - third;
    const c2y = points[i + 1].y - tangent[i + 1] * third;
    path += ` C ${c1x.toFixed(1)} ${c1y.toFixed(1)} ${c2x.toFixed(1)} ${c2y.toFixed(1)} ${points[i + 1].x.toFixed(1)} ${points[i + 1].y.toFixed(1)}`;
  }
  return path;
}

/** Percentage change from the first to the last trend value, or null when it cannot be stated. */
export function trendChange(values: number[]): number | null {
  if (values.length < 2) return null;
  const first = values[0];
  const last = values[values.length - 1];
  if (!(first > 0)) return null;
  return (last - first) / first * 100;
}
