"use client";

import Link from "next/link";
import { useState } from "react";
import EditionCover from "@/components/EditionCover";
import { formatPrice, median, type AmountsByCurrency } from "@/lib/fx";
import { headlinePrice, monotonePath } from "@/lib/priceTrend";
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

function shortDate(date: string) {
  return new Date(`${date}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
}

/** Homepage taste of an edition page: pick a book, see what copies sold for. */
export default function PriceCheck({ books }: { books: PriceCheckBook[] }) {
  const { currency } = useMarketCurrency();
  const [selectedId, setSelectedId] = useState(books[0].id);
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
  const at = (price: number, time: number) => ({
    x: PAD + (span ? (time - first) / span : .5) * (WIDTH - PAD * 2),
    y: PAD + (high > low ? (high - price) / (high - low) : .5) * (HEIGHT - PAD * 2),
  });
  const line = dates.length >= 3 ? dates.map((entry) => at(entry.price, entry.time)) : [];

  return <div className="rar-price-check">
    <div className="rar-price-check-picks" role="group" aria-label="Choose a book">
      {books.map((entry) => <button aria-label={`${entry.name}${entry.japanese ? ", Japanese" : ""}`} aria-pressed={entry.id === book.id} key={entry.id} onClick={() => setSelectedId(entry.id)} type="button">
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
        <div className="rar-price-check-plot">
          <svg aria-hidden="true" preserveAspectRatio="none" viewBox={`0 0 ${WIDTH} ${HEIGHT}`}>{line.length ? <path d={monotonePath(line)} /> : null}</svg>
          {sales.map((sale, index) => {
            const point = at(sale.price, Date.parse(sale.date));
            return <i key={`${sale.date}-${index}`} style={{ left: `${point.x / WIDTH * 100}%`, top: `${point.y / HEIGHT * 100}%` }} title={`${formatPrice(sale.price, currency)} · ${shortDate(sale.date)}`} />;
          })}
        </div>
        <figcaption><span>{shortDate(sales[0].date)}</span><b>{formatPrice(low, currency, 0)} to {formatPrice(high, currency, 0)}</b><span>{shortDate(sales.at(-1)!.date)}</span></figcaption>
      </figure> : null}
    </div>
  </div>;
}
