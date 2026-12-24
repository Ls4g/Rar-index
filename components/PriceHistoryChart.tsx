"use client";

import { useId, useMemo, useRef, useState } from "react";
import type { KeyboardEvent as ReactKeyboardEvent, PointerEvent as ReactPointerEvent } from "react";
import { convertSale, formatPrice, median, type ConvertedSale, type FxRate } from "@/lib/fx";
import { useMarketCurrency } from "@/lib/useMarketCurrency";
import ChartRangeSelector from "@/components/ChartRangeSelector";
import { chartRange, chartRangeCutoff, type ChartRangeKey } from "@/lib/chartRanges";
import { MIN_COMPARABLE_SALES } from "@/lib/printClassification";
import { publicListingUrl } from "@/lib/liveListings";
import { headlinePrice, monotonePath, monotoneSegments, trendMilestones } from "@/lib/priceTrend";
import { buildPriceSeries, mayDrawPriceLine, mayDrawPriceRangeLine, seriesColourIndex, type PriceSeries, type SeriesSale } from "@/lib/priceSeries";

type PriceHistoryChartProps = { sales: SeriesSale[]; rates: FxRate[] };
type DisplaySale = ConvertedSale<SeriesSale>;
type DisplaySeries = PriceSeries<SeriesSale> & { convertedSales: DisplaySale[] };
type Market = "raw" | "graded";

const CHART_WIDTH = 720;
const CHART_HEIGHT = 240;
const INSET_X = 12;
const INSET_Y = 18;
const QUIET_GAP_MS = 60 * 86_400_000;
// Up to this many sale dates, every one gets a dot; past it, only the turns.
const MAX_DOTS = 12;

function saleTime(date: string) {
  // Noon UTC avoids the BST midnight rollover that once put 1 May at 30 Apr.
  return Date.parse(`${date}T12:00:00Z`);
}

function formatSaleDate(date: string) {
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(saleTime(date));
}

function formatAxisDate(time: number, includeYear: boolean) {
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric", month: "short", ...(includeYear ? { year: "2-digit" } : {}), timeZone: "UTC",
  }).format(time);
}

function formatAxisPrice(value: number, currency: string) {
  return formatPrice(value, currency, value > 0 && value < 10 ? 2 : 0);
}

function priceScale(lowest: number, highest: number) {
  const spread = highest - lowest;
  const padding = spread ? spread * 0.18 : Math.max(highest * 0.12, 1);
  const targetMin = Math.max(0, lowest - padding);
  const targetMax = highest + padding;
  const roughStep = (targetMax - targetMin) / 4;
  const magnitude = 10 ** Math.floor(Math.log10(roughStep));
  const step = [1, 2, 2.5, 5, 10].map((multiple) => multiple * magnitude).find((candidate) => candidate >= roughStep) ?? 10 * magnitude;
  // Round labels to a readable scale rather than making sale-derived values
  // such as £34.73 or £197.93 look like meaningful benchmarks.
  return {
    min: Number((Math.floor(targetMin / step) * step).toFixed(6)),
    max: Number((Math.ceil(targetMax / step) * step).toFixed(6)),
  };
}

function priceRuler(min: number, max: number) {
  const span = max - min || 1;
  const magnitude = 10 ** Math.floor(Math.log10(span / 4));
  const steps = [1, 2, 2.5, 5, 10].map((multiple) => multiple * magnitude);
  // Prefer a round increment that divides the scale into three to six bands.
  // Black Clover's £0–£400 scale therefore gets £100 labels, while much
  // larger or smaller markets keep a readable number of labels.
  const step = steps.find((candidate) => {
    const bands = span / candidate;
    return bands >= 3 && bands <= 6 && Math.abs(bands - Math.round(bands)) < 0.000001;
  }) ?? steps.find((candidate) => span / candidate <= 5) ?? 10 * magnitude;
  const values = Array.from({ length: Math.floor(span / step) + 1 }, (_, index) => Number((min + index * step).toFixed(6)));
  if (Math.abs(values.at(-1)! - max) > 0.000001) values.push(max);
  const y = (value: number) => INSET_Y + (max - value) / span * (CHART_HEIGHT - INSET_Y * 2);
  const major = values.map((value) => ({ value, y: y(value) }));
  const minor = values.slice(0, -1).flatMap((value, index) =>
    [1, 2, 3].map((quarter) => ({
      y: y(value + (values[index + 1] - value) * quarter / 4),
      midpoint: quarter === 2,
    }))
  );
  return { major, minor };
}

function pointKey(sale: DisplaySale) {
  return sale.id ?? `${sale.sold_date}-${sale.sale_price}-${sale.currency}`;
}

function prepareSeries(sales: SeriesSale[], currency: ReturnType<typeof useMarketCurrency>["currency"], rates: FxRate[]) {
  const built = buildPriceSeries(sales);
  const series: DisplaySeries[] = built.map((entry) => {
    const convertedSales = entry.sales
      .map((sale) => convertSale(sale, currency, rates))
      .filter((sale): sale is DisplaySale => Boolean(sale));
    return { ...entry, convertedSales, chartable: mayDrawPriceLine(convertedSales.length) };
  });
  return {
    series: series.filter((entry) => entry.convertedSales.length),
    missingRates: built.reduce((total, entry) => total + entry.sales.filter((sale) => !convertSale(sale, currency, rates)).length, 0),
    missingDetails: sales.length - built.reduce((total, entry) => total + entry.sales.length, 0),
  };
}

function gradeNumber(series: DisplaySeries) {
  return Number(series.grading.match(/\d+(?:\.\d+)?/)?.[0] ?? 0);
}

function makePlot(sales: DisplaySale[]) {
  if (!sales.length) return null;
  const ordered = [...sales].sort((a, b) => String(a.sold_date).localeCompare(String(b.sold_date)));
  const times = ordered.map((sale) => saleTime(String(sale.sold_date)));
  const firstTime = times[0];
  const lastTime = times.at(-1) as number;
  const span = lastTime - firstTime;
  const values = ordered.map((sale) => sale.converted_price);
  const lowest = Math.min(...values);
  const highest = Math.max(...values);
  const { min, max } = priceScale(lowest, highest);
  const yRange = max - min || 1;
  const bottom = CHART_HEIGHT - INSET_Y;
  const points = ordered.map((sale, index) => ({
    sale,
    x: INSET_X + (span ? (times[index] - firstTime) / span : 0.5) * (CHART_WIDTH - INSET_X * 2),
    y: INSET_Y + (max - sale.converted_price) / yRange * (CHART_HEIGHT - INSET_Y * 2),
  }));
  // The line runs through the sales themselves, so every rise and dip shows
  // and the hover marker sits on the line. Sales on one date count once, at
  // their median. The headline price is still the smoothed trend
  // (lib/priceTrend.ts), so one odd copy can't swing it.
  const byDate = new Map<number, number[]>();
  points.forEach((point, index) => byDate.set(point.x, [...(byDate.get(point.x) ?? []), values[index]]));
  const dates = [...byDate.entries()].sort((a, b) => a[0] - b[0]);
  const dateMedians = dates.map(([, prices]) => {
    const sorted = [...prices].sort((a, b) => a - b);
    const middle = Math.floor(sorted.length / 2);
    return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
  });
  const linePoints = dates.map(([x], index) => ({ x, y: INSET_Y + (max - dateMedians[index]) / yRange * (CHART_HEIGHT - INSET_Y * 2) }));
  const line = monotonePath(linePoints);
  // A long stretch with no sales is drawn dashed, so it can't read as a steady rise or fall.
  const pieces = monotoneSegments(linePoints).map((segment, index) => ({
    d: `M ${linePoints[index].x.toFixed(1)} ${linePoints[index].y.toFixed(1)} ${segment}`,
    quiet: (linePoints[index + 1].x - linePoints[index].x) / (CHART_WIDTH - INSET_X * 2) * span >= QUIET_GAP_MS,
  }));
  const trendPoints = linePoints;
  const area = trendPoints.length > 1
    ? `${line} L ${trendPoints.at(-1)!.x.toFixed(1)} ${bottom} L ${trendPoints[0].x.toFixed(1)} ${bottom} Z`
    : "";
  // Calendar ticks describe the time axis, not additional sales. The exact
  // date of each recorded sale remains available through the point inspector.
  const dayCount = Math.round(span / 86_400_000);
  const tickCount = Math.min(5, dayCount + 1);
  const includeYear = new Date(firstTime).getUTCFullYear() !== new Date(lastTime).getUTCFullYear();
  const labels = Array.from({ length: tickCount }, (_, index) => {
    const time = tickCount === 1 ? firstTime : firstTime + span * index / (tickCount - 1);
    return formatAxisDate(time, includeYear);
  });
  const dateMarks = dates.map(([x, prices], index) => ({ x, y: linePoints[index].y, value: dateMedians[index], count: prices.length }));
  return { points, line, pieces, area, labels, max, min, yRange, span, dateMarks, ruler: priceRuler(min, max), firstTime, lastTime, headline: headlinePrice(values, dateMedians), trendEnd: trendPoints.at(-1)!, trendEndValue: dateMedians.at(-1) as number, milestones: trendMilestones(dateMedians).filter((index) => index < linePoints.length - 1).map((index) => ({ ...linePoints[index], value: dateMedians[index], low: index > 0 && dateMedians[index - 1] > dateMedians[index] })) };
}

function ThingsToKnow() {
  return (
    <details className="price-things-to-know">
      <summary>About these sale prices</summary>
      <ul>
        <li>The line joins <strong>verified completed sales</strong> in date order; move along it to see each one. Between two sales it is only a connector, <strong>not a price RAR observed</strong>.</li>
        <li>With 10 or more sales the headline price is a <strong>smoothed trend</strong> (the median of the latest sale and its neighbours), and the percentage compares it with the start of the chosen range. With fewer, it is the <strong>median of all of them</strong> and no percentage is shown.</li>
        <li><strong>Raw and graded copies never share a chart scale.</strong> First prints, later printings and different grades remain separate selectable groups.</li>
        <li><strong>Later printing</strong> means any copy not proven to be a first print. Open the original listing to check its exact printing.</li>
        <li>Condition, completeness, signatures and included extras can affect individual sale prices. <strong>Check the original listing</strong> for context.</li>
        <li>RAR keeps the <strong>original price and currency</strong>, then converts it at the reference rate for the sale date.</li>
        <li>An eBay source can say <strong>“Ended” rather than “Sold”</strong> and still be a real sale: a seller with several copies may sell one and later end the listing, and eBay clears purchase history after about 90 days. <strong>Every sale RAR verifies was marked as sold on eBay at the time it was checked.</strong></li>
      </ul>
    </details>
  );
}

export default function PriceHistoryChart({ sales, rates }: PriceHistoryChartProps) {
  const { currency } = useMarketCurrency();
  const [range, setRange] = useState<ChartRangeKey>("MAX");
  const [market, setMarket] = useState<Market>("raw");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [activeKey, setActiveKey] = useState<string | null>(null);
  const [inspecting, setInspecting] = useState(false);
  // Where the pointer sits on the drawn line: any date, like a trading
  // chart. On a sale date it snaps to that sale; between sales it says so.
  const [cursor, setCursor] = useState<{ x: number; y: number; value: number; time: number; saleCount: number } | null>(null);
  const linePath = useRef<SVGPathElement>(null);

  const prepared = useMemo(() => prepareSeries(sales, currency, rates), [sales, currency, rates]);
  const raw = prepared.series.filter((entry) => !entry.graded);
  const graded = prepared.series.filter((entry) => entry.graded);
  const activeMarket: Market = market === "raw" && !raw.length ? "graded" : market === "graded" && !graded.length ? "raw" : market;
  const choices = activeMarket === "raw" ? raw : graded;
  const preferred = choices.find((entry) => entry.chartable) ?? choices[0];
  const selected = choices.find((entry) => entry.id === selectedId) ?? preferred;
  const cutoff = chartRangeCutoff(range);
  const inRange = selected?.convertedSales.filter((sale) => cutoff === null || saleTime(String(sale.sold_date)) >= cutoff) ?? [];
  const usingFallback = Boolean(selected && cutoff !== null && !inRange.length);
  const shownSales = usingFallback ? selected?.convertedSales ?? [] : inRange;
  const distinctDates = new Set(shownSales.map((sale) => sale.sold_date)).size;
  // The three-sale evidence bar belongs to the comparison group, not the
  // viewport. A short range should never replace an established chart with
  // a different UI; one sale is a point and two dated sales can retain a line.
  const hasLine = mayDrawPriceRangeLine(selected?.convertedSales.length ?? 0, shownSales.map((sale) => String(sale.sold_date)));
  const plot = makePlot(shownSales);
  const active = plot?.points.find((point) => pointKey(point.sale) === activeKey) ?? plot?.points.at(-1) ?? null;
  const colourIndex = selected ? seriesColourIndex(prepared.series, selected.id) : 0;
  const lowSale = shownSales.length ? shownSales.reduce((best, sale) => sale.converted_price < best.converted_price ? sale : best) : null;
  const highSale = shownSales.length ? shownSales.reduce((best, sale) => sale.converted_price > best.converted_price ? sale : best) : null;
  const latestSale = plot?.points.at(-1)?.sale ?? null;
  const headline = plot?.headline ?? null;
  const change = headline?.change ?? null;
  // Most graded groups hold one sale each. A page of single dots says nothing,
  // so until a grade has enough sales for a line they are listed side by side.
  const showGradeTable = activeMarket === "graded" && !graded.some((entry) => entry.chartable);
  const gradientId = `price-trend-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;

  function inspectAt(clientX: number, element: HTMLDivElement) {
    if (!plot) return;
    const rect = element.getBoundingClientRect();
    if (!rect.width) return;
    const x = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width)) * CHART_WIDTH;
    const nearest = plot.points.reduce((best, point) => Math.abs(point.x - x) < Math.abs(best.x - x) ? point : best);
    setActiveKey(pointKey(nearest.sale));
    setCursor(cursorAt(x));
  }

  function cursorAt(rawX: number) {
    if (!plot || plot.dateMarks.length < 2) return null;
    const first = plot.dateMarks[0];
    const last = plot.dateMarks.at(-1)!;
    const x = Math.max(first.x, Math.min(last.x, rawX));
    const timeAt = (atX: number) => plot.firstTime + (plot.span ? (atX - INSET_X) / (CHART_WIDTH - INSET_X * 2) * plot.span : 0);
    const mark = plot.dateMarks.reduce((best, entry) => Math.abs(entry.x - x) < Math.abs(best.x - x) ? entry : best);
    if (Math.abs(mark.x - x) <= 6) return { x: mark.x, y: mark.y, value: mark.value, time: timeAt(mark.x), saleCount: mark.count };
    // Between sales: the point of the drawn curve at this x. The path runs
    // left to right, so its length can be searched for the x.
    const path = linePath.current;
    let y = mark.y;
    if (path) {
      let low = 0;
      let high = path.getTotalLength();
      for (let step = 0; step < 24; step += 1) {
        const middle = (low + high) / 2;
        if (path.getPointAtLength(middle).x < x) low = middle; else high = middle;
      }
      y = path.getPointAtLength((low + high) / 2).y;
    }
    const value = plot.max - (y - INSET_Y) / (CHART_HEIGHT - INSET_Y * 2) * plot.yRange;
    return { x, y, value, time: timeAt(x), saleCount: 0 };
  }

  function handleKeyDown(event: ReactKeyboardEvent<HTMLDivElement>) {
    if (!plot || !active) return;
    const index = plot.points.findIndex((point) => pointKey(point.sale) === pointKey(active.sale));
    const next = event.key === "ArrowRight" ? index + 1 : event.key === "ArrowLeft" ? index - 1 : event.key === "Home" ? 0 : event.key === "End" ? plot.points.length - 1 : null;
    if (next === null) return;
    event.preventDefault();
    const target = plot.points[Math.max(0, Math.min(plot.points.length - 1, next))];
    setActiveKey(pointKey(target.sale));
    setCursor(cursorAt(target.x));
  }

  if (!prepared.series.length) {
    return (
      <div className="price-history-multi market-chart-empty">
        <div className="price-history-heading"><div><p className="eyebrow">RAR market history</p><h2>Price history</h2></div></div>
        <p>No sale prices can be plotted yet.{prepared.missingRates ? ` ${prepared.missingRates} sale${prepared.missingRates === 1 ? " needs" : "s need"} an exchange rate.` : ""}</p>
        <ThingsToKnow />
      </div>
    );
  }

  return (
    <div className="price-history-multi market-chart" data-series-colour={colourIndex}>
      <div className="price-history-heading">
        <div>
          <h2>Price history</h2>
          <p className="market-chart-subtitle">Verified completed sales of this exact edition, never listings. Raw and graded copies are never mixed.</p>
        </div>
      </div>

      <div className="market-chart-toolbar">
        <div className="market-chart-markets" aria-label="Choose sale type">
          {(["raw", "graded"] as const).map((value) => {
            const groups = value === "raw" ? raw : graded;
            const count = groups.reduce((total, entry) => total + entry.convertedSales.length, 0);
            return groups.length ? (
              <button aria-pressed={activeMarket === value} className={activeMarket === value ? "is-active" : ""} key={value} onClick={() => { setMarket(value); setActiveKey(null); setInspecting(false); }} type="button">
                {value === "raw" ? "Raw" : "Graded"}<span>{count}</span>
              </button>
            ) : null;
          })}
        </div>
        <ChartRangeSelector label="Price history time range" onChange={(next) => { setRange(next); setActiveKey(null); setInspecting(false); }} value={range} />
      </div>

      {choices.length > 1 && !showGradeTable ? (
        <div className="market-chart-groups" aria-label="Choose printing or grade">
          {choices.map((entry) => (
            <button aria-pressed={selected?.id === entry.id} className={selected?.id === entry.id ? "is-active" : ""} key={entry.id} onClick={() => { setSelectedId(entry.id); setActiveKey(null); setInspecting(false); }} type="button">
              <strong>{entry.label.replace(" · Graded · ", " · ")}</strong><span>{entry.convertedSales.length} sale{entry.convertedSales.length === 1 ? "" : "s"}</span>
            </button>
          ))}
        </div>
      ) : null}

      {showGradeTable ? (
        <table className="market-grade-table">
          <caption>Each grade is its own market, so these are never averaged together. A chart appears once one grade has {MIN_COMPARABLE_SALES} sales.</caption>
          <thead><tr><th scope="col">Grade</th><th scope="col">Printing</th><th scope="col">Price</th><th scope="col">Latest sale</th></tr></thead>
          <tbody>
            {[...graded].sort((left, right) => gradeNumber(right) - gradeNumber(left) || left.kind.localeCompare(right.kind)).map((entry) => {
              const latest = entry.convertedSales.at(-1)!;
              return <tr key={entry.id}>
                <th scope="row">{entry.grading.replace(/^Graded · /, "")}</th>
                <td>{entry.kind === "first_print" ? "First print" : "Later printing"}</td>
                <td><strong>{formatPrice(median(entry.convertedSales.map((sale) => sale.converted_price))!, currency)}</strong>{entry.convertedSales.length > 1 ? <small> median of {entry.convertedSales.length}</small> : null}</td>
                <td>{latest.source_listing_url ? <a href={publicListingUrl(latest.source_listing_url)} rel="noreferrer" target="_blank">{formatSaleDate(String(latest.sold_date))} ↗</a> : formatSaleDate(String(latest.sold_date))}</td>
              </tr>;
            })}
          </tbody>
        </table>
      ) : selected && active && plot ? (
        <>
          {usingFallback ? <p className="chart-range-note" role="status">No {selected.label.toLowerCase()} sales in {chartRange(range).phrase}; showing all recorded dates.</p> : null}
          <div className="market-chart-feature">
            <div className="market-chart-headline">
              <p className="market-chart-group-name">{selected.label}<span>{activeMarket === "raw" ? "Raw" : "Graded"}</span></p>
              {hasLine && headline ? (
                <>
                  <div className="market-chart-price-row">
                    <strong className="market-chart-active-price">{formatPrice(headline.value, currency)}</strong>
                    {change !== null ? <span className={`market-chart-change ${change >= 0 ? "is-up" : "is-down"}`}>{change >= 0 ? "+" : ""}{change.toFixed(2)}%<small>{usingFallback ? " (all recorded)" : ` (${chartRange(range).phrase.replace(/^the /, "")})`}</small></span> : null}
                  </div>
                  <p className="market-chart-active-date">{headline.isTrend ? "Trend price: the median of the latest sales, not a single sale." : `Typical price: the median of ${shownSales.length} sales. Too few yet to call a trend.`}</p>
                </>
              ) : (
                <>
                  <strong className="market-chart-active-price">{formatPrice(active.sale.converted_price, currency)}</strong>
                  <p className="market-chart-active-date">Sold {formatSaleDate(String(active.sale.sold_date))}{active.sale.currency !== currency ? ` · originally ${formatPrice(active.sale.sale_price, active.sale.currency)}` : ""}</p>
                </>
              )}
            </div>
            {lowSale && highSale ? (
              <dl className="market-chart-stats">
                <div><dt>Low</dt><dd>{formatPrice(lowSale.converted_price, currency)}</dd><small>{formatSaleDate(String(lowSale.sold_date))}</small></div>
                <div><dt>High</dt><dd>{formatPrice(highSale.converted_price, currency)}</dd><small>{formatSaleDate(String(highSale.sold_date))}</small></div>
                <div><dt>Total sold</dt><dd>{shownSales.length}</dd><small>verified</small></div>
                <div><dt>Latest sale</dt><dd>{formatAxisDate(plot.lastTime, true)}</dd><small>{formatPrice(latestSale!.converted_price, currency)}</small></div>
              </dl>
            ) : null}
          </div>

          <div className="market-chart-frame">
                <div className="market-chart-y-axis" aria-label={`Price scale from ${formatPrice(plot.min, currency)} to ${formatPrice(plot.max, currency)}`}>
                  {plot.ruler.major.map(({ value, y }) => (
                    <span key={value} style={{ top: `${y / CHART_HEIGHT * 100}%` }}>{formatAxisPrice(value, currency)}</span>
                  ))}
                </div>
                <div className="market-chart-plot" aria-label={`Verified ${selected.label} sales from ${formatSaleDate(String(plot.points[0].sale.sold_date))} to ${formatSaleDate(String(plot.points.at(-1)!.sale.sold_date))}. Use arrow keys to inspect individual sales.`} onBlur={() => setInspecting(false)} onFocus={() => setInspecting(true)} onKeyDown={handleKeyDown} onPointerDown={(event: ReactPointerEvent<HTMLDivElement>) => { inspectAt(event.clientX, event.currentTarget); setInspecting(true); }} onPointerLeave={(event: ReactPointerEvent<HTMLDivElement>) => { if (event.pointerType !== "touch") setInspecting(false); }} onPointerMove={(event: ReactPointerEvent<HTMLDivElement>) => { inspectAt(event.clientX, event.currentTarget); setInspecting(true); }} role="group" tabIndex={0}>
                  <svg aria-hidden="true" preserveAspectRatio="none" viewBox={`0 0 ${CHART_WIDTH} ${CHART_HEIGHT}`}>
                    <defs>
                      <linearGradient id={`${gradientId}-area`} x1="0" x2="0" y1="0" y2="1">
                        <stop className="market-chart-area-top" offset="0%" />
                        <stop className="market-chart-area-bottom" offset="100%" />
                      </linearGradient>
                    </defs>
                    {plot.ruler.major.map(({ value, y }) => <line className="market-chart-grid" key={value} x1="0" x2={CHART_WIDTH} y1={y} y2={y} />)}
                    {hasLine ? <><path className="market-chart-area" d={plot.area} style={{ fill: `url(#${gradientId}-area)` }} /><path d={plot.line} fill="none" ref={linePath} />{plot.pieces.map((piece) => <path className={`market-chart-line${piece.quiet ? " is-quiet-gap" : ""}`} d={piece.d} key={piece.d} />)}</> : null}
                                      </svg>
                  {(() => {
                    // With a line: the crosshair rides the line at the pointer.
                    const at = hasLine && inspecting ? cursor : null;
                    if (!at) return null;
                    const date = new Date(at.time).toISOString().slice(0, 10);
                    return <>
                      <span aria-hidden="true" className="market-chart-guide-line" style={{ left: `${at.x / CHART_WIDTH * 100}%`, top: `${INSET_Y / CHART_HEIGHT * 100}%`, bottom: `${INSET_Y / CHART_HEIGHT * 100}%` }} />
                      <span aria-hidden="true" className="market-chart-marker" style={{ left: `${at.x / CHART_WIDTH * 100}%`, top: `${at.y / CHART_HEIGHT * 100}%` }} />
                      <span aria-hidden="true" className={`market-chart-tooltip${at.y < 60 ? " is-below" : ""}`} style={{ left: `${Math.max(16, Math.min(84, at.x / CHART_WIDTH * 100))}%`, top: `${at.y / CHART_HEIGHT * 100}%` }}>
                        <strong>{formatPrice(at.value, currency)}</strong>
                        <small>{formatSaleDate(date)}</small>
                        {at.saleCount ? <small className="market-chart-tooltip-kind">{at.saleCount === 1 ? "1 sale" : `${at.saleCount} sales · median`}</small> : null}
                      </span>
                    </>;
                  })()}
                  {/* With a trend line, only its turning points are marked, so the
                      reader sees one clear line; every sale is still on hover.
                      Without one, each sale is a point, as before. */}
                  {hasLine
                    ? <>{plot.dateMarks.length <= MAX_DOTS ? plot.dateMarks.map((mark) => <span aria-hidden="true" className="market-chart-sale-point" key={`d-${mark.x}`} style={{ left: `${mark.x / CHART_WIDTH * 100}%`, top: `${mark.y / CHART_HEIGHT * 100}%` }} />) : null}
                      {plot.milestones.map((milestone) => <span aria-hidden="true" className={`market-chart-milestone${milestone.low ? " is-low" : ""}`} key={`m-${milestone.x}`} style={{ left: `${milestone.x / CHART_WIDTH * 100}%`, top: `${milestone.y / CHART_HEIGHT * 100}%` }}><small>{formatAxisPrice(milestone.value, currency)}</small></span>)}</>
                    : plot.points.map((point) => <span aria-hidden="true" className="market-chart-sale-point" key={pointKey(point.sale)} style={{ left: `${point.x / CHART_WIDTH * 100}%`, top: `${point.y / CHART_HEIGHT * 100}%` }} />)}
                  {active && !hasLine ? <span aria-hidden="true" className="market-chart-marker" style={{ left: `${active.x / CHART_WIDTH * 100}%`, top: `${active.y / CHART_HEIGHT * 100}%` }} /> : null}
                  {hasLine && !inspecting ? <span aria-hidden="true" className="market-chart-end-label" style={{ left: `${plot.trendEnd.x / CHART_WIDTH * 100}%`, top: `${plot.trendEnd.y / CHART_HEIGHT * 100}%` }}>{formatAxisPrice(plot.trendEndValue, currency)}</span> : null}
                  {distinctDates === 1 && shownSales.length > 1 ? <span className="market-chart-overlap-label">{shownSales.length} sales on {formatAxisDate(plot.firstTime, false)}</span> : null}
                  {active && inspecting && !hasLine ? <span aria-hidden="true" className={`market-chart-tooltip${active.y < 60 ? " is-below" : ""}`} style={{ left: `${Math.max(16, Math.min(84, active.x / CHART_WIDTH * 100))}%`, top: `${active.y / CHART_HEIGHT * 100}%` }}><strong>{formatPrice(active.sale.converted_price, currency)}</strong><small>{formatSaleDate(String(active.sale.sold_date))}</small></span> : null}
                </div>
          </div>
          <div className={`market-chart-x-axis${plot.labels.length === 1 ? " is-single" : ""}${plot.labels.length === 5 ? " has-five-ticks" : ""}`} aria-label="Calendar dates, earliest to latest">
            {plot.labels.map((label, index) => <span key={`${label}-${index}`}>{label}</span>)}
          </div>
          <p className="market-chart-selected-sale">
            <span>{inspecting ? "Nearest sale" : "Latest sale"}</span>
            <strong>{formatPrice(active.sale.converted_price, currency)}</strong>
            {formatSaleDate(String(active.sale.sold_date))}{active.sale.currency !== currency ? ` · originally ${formatPrice(active.sale.sale_price, active.sale.currency)}` : ""}
            {active.sale.source_listing_url ? <a href={publicListingUrl(active.sale.source_listing_url)} rel="noreferrer" target="_blank">Original listing ↗</a> : null}
          </p>
          <p className="market-chart-footnote">{hasLine ? "The line joins the verified sales in date order (several on one day count as their median), so every rise and dip shows. Move along it to see each sale. A dashed stretch means no sales for two months or more." : "Each point is a recorded sale. Sales on the same date and at the same price can overlap; their individual receipts are listed below."}</p>
          {!hasLine ? (
            <div className="market-chart-sparse">
              <p>{!selected.chartable
                ? `${shownSales.length} sale${shownSales.length === 1 ? "" : "s"} in this group. ${MIN_COMPARABLE_SALES} comparable sales are needed before RAR draws a trend line.`
                : distinctDates === 1 && shownSales.length > 1
                  ? `${shownSales.length} sales share the same date. They remain separate receipts below, even if their points overlap on the chart.`
                  : "Only one sale falls in this time range. It remains on the chart as a point, with its receipt below."}</p>
              <div className="market-chart-sale-cards">
                {[...shownSales].reverse().map((sale) => (
                  <div className="market-chart-sale-card" key={pointKey(sale)}>
                    <strong>{formatPrice(sale.converted_price, currency)}</strong>
                    <span>{formatSaleDate(String(sale.sold_date))}</span>
                    {sale.currency !== currency ? <small>Originally {formatPrice(sale.sale_price, sale.currency)}</small> : null}
                    {sale.source_listing_url ? <a href={publicListingUrl(sale.source_listing_url)} rel="noreferrer" target="_blank">Original sale ↗</a> : null}
                  </div>
                ))}
              </div>
            </div>
          ) : null}
        </>
      ) : null}

      {prepared.missingRates || prepared.missingDetails ? <p className="chart-note">{prepared.missingRates ? `${prepared.missingRates} sale${prepared.missingRates === 1 ? " needs" : "s need"} an exchange rate. ` : ""}{prepared.missingDetails ? `${prepared.missingDetails} sale${prepared.missingDetails === 1 ? " needs" : "s need"} a date or grading review.` : ""}</p> : null}
      <ThingsToKnow />
    </div>
  );
}
