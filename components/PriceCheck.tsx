"use client";

import Link from "next/link";
import { useState } from "react";
import EditionCover from "@/components/EditionCover";
import { formatPrice, median, type AmountsByCurrency } from "@/lib/fx";
import { headlinePrice, monotonePath, monotoneSegments } from "@/lib/priceTrend";
import { useMarketCurrency } from "@/lib/useMarketCurrency";

export type PriceCheckBook = {
  id: string;
  title: string | null;
  series: string | null;
  volumeNumber: string | null;
  language: string | null;
  publisher: string | null;
  coverUrl: string | null;
  coverStatus: string | null;
  name: string;
  japanese: boolean;
  /** "First print" or "Later printing"; raw copies only. */
  printing: string;
  sales: Array<{ date: string; amounts: AmountsByCurrency }>;
};

const WIDTH = 640;
const HEIGHT = 190;
const PAD = 14;
const QUIET_GAP_MS = 60 * 86_400_000; // no sales for two months: dashed, as on the edition page

/** Round prices for the scale: three to five lines that hold every sale. */
function priceTicks(low: number, high: number) {
  const rough = Math.max((high - low) * 1.25, high * .2, .5) / 3;
  const size = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 2.5, 5, 10].map((multiple) => multiple * size).find((candidate) => candidate >= rough)!;
  const from = Math.floor(low / step);
  return Array.from({ length: Math.ceil(high / step) - from + 1 }, (_, index) => (from + index) * step);
}

function shortDate(date: string, year = true) {
  return new Date(`${date}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", ...(year ? { year: "numeric" } : {}), timeZone: "UTC" });
}

/** Homepage taste of an edition page: pick a book, see what copies sold for. */
export default function PriceCheck({ books }: { books: PriceCheckBook[] }) {
  const { currency } = useMarketCurrency();
  const [selectedId, setSelectedId] = useState(books[0].id);
  const [inspected, setInspected] = useState<number | null>(null);
  const book = books.find((entry) => entry.id === selectedId) ?? books[0];
  const sales = book.sales.flatMap((sale) => {
    const price = sale.amounts[currency];
    return price === null ? [] : [{ date: sale.date, price }];
  });
  const byDate = new Map<string, number[]>();
  for (const sale of sales) byDate.set(sale.date, [...(byDate.get(sale.date) ?? []), sale.price]);
  const dates = [...byDate].map(([date, prices]) => ({ date, price: median(prices)!, time: Date.parse(date) }));
  const headline = headlinePrice(sales.map((sale) => sale.price), dates.map((entry) => entry.price));
  const low = Math.min(...sales.map((sale) => sale.price));
  const high = Math.max(...sales.map((sale) => sale.price));
  const first = dates[0]?.time ?? 0;
  const span = (dates.at(-1)?.time ?? 0) - first;
  const ticks = sales.length > 1 ? priceTicks(low, high) : [0, 1];
  const bottom = ticks[0];
  const top = ticks[ticks.length - 1] > bottom ? ticks[ticks.length - 1] : bottom + 1;
  const yAt = (price: number) => PAD + (top - price) / (top - bottom) * (HEIGHT - PAD * 2);
  const at = (price: number, time: number) => ({ x: PAD + (span ? (time - first) / span : .5) * (WIDTH - PAD * 2), y: yAt(price) });
  const line = dates.length >= 3 ? dates.map((entry) => at(entry.price, entry.time)) : [];
  const pieces = monotoneSegments(line).map((segment, index) => ({
    d: `M ${line[index].x.toFixed(1)} ${line[index].y.toFixed(1)} ${segment}`,
    quiet: dates[index + 1].time - dates[index].time >= QUIET_GAP_MS,
  }));
  const area = line.length ? `${monotonePath(line)} L ${line[line.length - 1].x} ${HEIGHT} L ${line[0].x} ${HEIGHT} Z` : "";
  const dots = sales.map((sale) => ({ ...sale, ...at(sale.price, Date.parse(sale.date)) }));
  const active = inspected === null ? null : dots[inspected] ?? null;
  const axisDates = [0, 1, 2, 3].map((part) => new Date(first + span * part / 3).toISOString().slice(0, 10));
  const latest = sales.at(-1);

  function inspectAt(clientX: number, plot: HTMLDivElement) {
    const box = plot.getBoundingClientRect();
    const x = (clientX - box.left) / box.width * WIDTH;
    setInspected(dots.reduce((best, dot, index) => Math.abs(dot.x - x) < Math.abs(dots[best].x - x) ? index : best, 0));
  }

  return <div className="rar-price-check">
    <div className="rar-price-check-picks" role="group" aria-label="Choose a book">
      {books.map((entry) => <button aria-label={`${entry.name}${entry.japanese ? ", Japanese" : ""}`} aria-pressed={entry.id === book.id} key={entry.id} onClick={() => { setSelectedId(entry.id); setInspected(null); }} type="button">
        <EditionCover imageStatus={entry.coverStatus} imageUrl={entry.coverUrl} language={entry.language} series={entry.series} title={entry.title} volumeNumber={entry.volumeNumber} />
      </button>)}
    </div>
    <div className="rar-price-check-result" aria-live="polite">
      <div className="rar-price-check-figure">
        <h3>{book.name}{book.japanese ? <i className="edition-jp-tag">JP</i> : null}</h3>
        <p>{book.printing} · ungraded</p>
        <strong>{headline ? formatPrice(headline.value, currency) : "—"}</strong>
        <span>{sales.length === 1 ? "The one sale so far" : `Typical of ${sales.length} real sales`}</span>
        <Link href={`/edition/${book.id}`}>See every sale ↗</Link>
      </div>
      {sales.length > 1 ? <figure>
        <div className="rar-price-check-chart">
          <div className="rar-price-check-scale" aria-hidden="true">{ticks.map((tick) => <span key={tick} style={{ top: `${yAt(tick) / HEIGHT * 100}%` }}>{formatPrice(tick, currency, tick % 1 ? 2 : 0)}</span>)}</div>
          <div className="rar-price-check-plot" role="img" aria-label={`${sales.length} sales of ${book.name}, from ${formatPrice(low, currency)} to ${formatPrice(high, currency)}`}
            onPointerDown={(event) => inspectAt(event.clientX, event.currentTarget)} onPointerMove={(event) => inspectAt(event.clientX, event.currentTarget)}
            onPointerLeave={(event) => { if (event.pointerType !== "touch") setInspected(null); }}>
            <svg aria-hidden="true" preserveAspectRatio="none" viewBox={`0 0 ${WIDTH} ${HEIGHT}`}>
              <defs><linearGradient id="rar-price-check-fill" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor="currentColor" stopOpacity=".2" /><stop offset="100%" stopColor="currentColor" stopOpacity="0" /></linearGradient></defs>
              {ticks.map((tick) => <line className="is-grid" key={tick} x1="0" x2={WIDTH} y1={yAt(tick)} y2={yAt(tick)} />)}
              {area ? <path d={area} fill="url(#rar-price-check-fill)" /> : null}
              {headline ? <line className="is-typical" x1="0" x2={WIDTH} y1={yAt(headline.value)} y2={yAt(headline.value)} /> : null}
              {pieces.map((piece) => <path className={piece.quiet ? "is-line is-quiet" : "is-line"} d={piece.d} key={piece.d} />)}
              {active ? <line className="is-guide" x1={active.x} x2={active.x} y1="0" y2={HEIGHT} /> : null}
            </svg>
            {dots.map((dot, index) => <i className={index === inspected ? "is-active" : ""} key={`${dot.date}-${index}`} style={{ left: `${dot.x / WIDTH * 100}%`, top: `${dot.y / HEIGHT * 100}%` }} />)}
            {active ? <div className={`rar-price-check-tip${active.y < 60 ? " is-below" : ""}`} style={{ left: `${Math.max(12, Math.min(88, active.x / WIDTH * 100))}%`, top: `${active.y / HEIGHT * 100}%` }}><b>{formatPrice(active.price, currency)}</b><small>{shortDate(active.date)}</small></div> : null}
          </div>
          <div className="rar-price-check-typical" aria-hidden="true">{headline ? <span style={{ top: `${yAt(headline.value) / HEIGHT * 100}%` }}>Typical</span> : null}</div>
          <div className="rar-price-check-dates" aria-hidden="true">{axisDates.map((date, index) => <span key={index}>{shortDate(date, false)}</span>)}</div>
        </div>
        <dl>
          <div><dt>Lowest</dt><dd>{formatPrice(low, currency)}</dd></div>
          <div><dt>Highest</dt><dd>{formatPrice(high, currency)}</dd></div>
          <div><dt>Last sold {shortDate(latest!.date, false)}</dt><dd>{formatPrice(latest!.price, currency)}</dd></div>
        </dl>
      </figure> : null}
    </div>
  </div>;
}
