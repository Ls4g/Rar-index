"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import type { OutcomeRow } from "@/components/ListingOutcomesPanel";
import { useStaffReviewer } from "@/lib/useStaffReviewer";

// Fast review: the sales inbox one card at a time, keyboard first.
//
// RAR has already done the legwork on every card here: eBay confirmed the
// listing sold, the price and date agree, it was one copy, and nothing in the
// title conflicts with the RAR edition. "Looks right" cards can be approved
// with one key; "Unsure" cards say why, and can only be denied here or opened
// in the full review. The approval itself is still the person's click: the
// server rebuilds the sale from eBay's own record and refuses anything that is
// no longer ready, exactly as the existing Approve button does.

export type FastReviewRow = OutcomeRow & { seriesKey: string; seriesLabel: string; looksRight: boolean; why: string };

function money(value: number | null, currency: string | null) {
  if (value === null || !currency) return "Price unavailable";
  try { return new Intl.NumberFormat("en-GB", { style: "currency", currency }).format(value); }
  catch { return `${currency} ${value.toFixed(2)}`; }
}

export default function FastSalesReview({ rows: initialRows }: { rows: FastReviewRow[] }) {
  const router = useRouter();
  const [reviewer, setReviewer] = useStaffReviewer();
  const [rows, setRows] = useState(initialRows);
  const [series, setSeries] = useState<string>("");
  const [index, setIndex] = useState(0);
  const [photo, setPhoto] = useState(0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [tally, setTally] = useState({ approved: 0, denied: 0 });

  const seriesChips = useMemo(() => {
    const counts = new Map<string, { label: string; ready: number; total: number }>();
    for (const row of rows) {
      const entry = counts.get(row.seriesKey) ?? { label: row.seriesLabel, ready: 0, total: 0 };
      entry.total += 1;
      if (row.looksRight) entry.ready += 1;
      counts.set(row.seriesKey, entry);
    }
    return [...counts.entries()].sort((a, b) => b[1].ready - a[1].ready || b[1].total - a[1].total || a[1].label.localeCompare(b[1].label));
  }, [rows]);

  // "Looks right" first, then unsure; within each, by series then volume order as loaded.
  const queue = useMemo(() => rows
    .filter((row) => !series || row.seriesKey === series)
    .sort((a, b) => Number(b.looksRight) - Number(a.looksRight) || a.seriesLabel.localeCompare(b.seriesLabel)), [rows, series]);
  const current = queue[Math.min(index, Math.max(0, queue.length - 1))] ?? null;
  const images = current?.preparedSale?.imageUrls ?? [];

  useEffect(() => { setPhoto(0); setError(""); }, [current?.id]);
  useEffect(() => { if (index > 0 && index >= queue.length) setIndex(Math.max(0, queue.length - 1)); }, [index, queue.length]);

  const decide = useCallback(async (approve: boolean) => {
    if (!current || saving) return;
    if (approve && !current.looksRight) { setError("This one is unsure, so it can't be approved here. Open the full review, or deny it."); return; }
    if (!reviewer.trim()) { setError("Add your initials first."); return; }
    setSaving(true);
    setError("");
    try {
      const response = await fetch("/api/listing-outcomes", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(approve
          ? { action: "approve-prepared-sale", outcomeId: current.id, reviewer: reviewer.trim() }
          : { decision: "dismiss", outcomeId: current.id, reviewer: reviewer.trim(), notes: "Denied in fast review after checking the listing." }),
      });
      const result = await response.json().catch(() => ({})) as { error?: string };
      if (!response.ok || result.error) throw new Error(result.error ?? "The decision could not be saved.");
      setRows((all) => all.filter((row) => row.id !== current.id));
      setTally((counts) => approve ? { ...counts, approved: counts.approved + 1 } : { ...counts, denied: counts.denied + 1 });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "The decision could not be saved.");
    } finally {
      setSaving(false);
    }
  }, [current, reviewer, saving]);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable)) return;
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      const key = event.key.toLowerCase();
      if (key === "v") { event.preventDefault(); void decide(true); }
      else if (key === "d") { event.preventDefault(); void decide(false); }
      else if (key === "arrowright" || key === "j") { event.preventDefault(); setIndex((value) => Math.min(value + 1, Math.max(0, queue.length - 1))); }
      else if (key === "arrowleft" || key === "k") { event.preventDefault(); setIndex((value) => Math.max(0, value - 1)); }
      else if (key === "o" && current) { event.preventDefault(); window.open(current.sourceListingUrl, "_blank", "noopener,noreferrer"); }
      else if (/^[1-9]$/.test(key) && Number(key) <= images.length) { event.preventDefault(); setPhoto(Number(key) - 1); }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [decide, queue.length, current, images.length]);

  const draft = current?.preparedSale ?? null;
  const done = tally.approved + tally.denied;

  return (
    <section className="fast-review" aria-labelledby="fast-review-heading">
      <div className="fast-review-top">
        <div>
          <p className="eyebrow"><Link href="/price-coverage">← Price coverage</Link></p>
          <h1 id="fast-review-heading">Fast review</h1>
          <p className="fast-review-tally">{queue.length} left{done ? ` · this session: ${tally.approved} approved, ${tally.denied} denied` : ""}</p>
        </div>
        <label>Reviewer initials<input aria-label="Reviewer initials" onChange={(event) => setReviewer(event.target.value)} placeholder="Your initials" value={reviewer} /></label>
      </div>

      {seriesChips.length > 1 ? (
        <div className="fast-review-chips" role="group" aria-label="Series">
          <button aria-pressed={!series} onClick={() => { setSeries(""); setIndex(0); }} type="button">All <span>{rows.length}</span></button>
          {seriesChips.map(([key, entry]) => (
            <button aria-pressed={series === key} key={key} onClick={() => { setSeries(key); setIndex(0); }} type="button">
              {entry.label} <span>{entry.ready ? `${entry.ready} ready` : entry.total}</span>
            </button>
          ))}
        </div>
      ) : null}

      {!current ? (
        <div className="fast-review-empty">
          <h2>{done ? "All clear." : "Nothing to review yet."}</h2>
          <p>{done ? `You approved ${tally.approved} and denied ${tally.denied}.` : "New findings appear here after eBay has checked them (each morning)."}</p>
          <button onClick={() => router.refresh()} type="button">Check for more</button>
        </div>
      ) : (
        <article className={`fast-review-card ${current.looksRight ? "is-ready" : "is-unsure"}`}>
          <div className="fast-review-photo">
            {images.length ? (
              <Image alt={`Listing photo ${photo + 1} of ${images.length}`} height={420} src={images[Math.min(photo, images.length - 1)]} unoptimized width={340} />
            ) : current.imageUrl ? (
              <Image alt="Listing photo" height={420} src={current.imageUrl} unoptimized width={340} />
            ) : <div className="fast-review-nophoto">No photo</div>}
            {images.length > 1 ? (
              <div className="fast-review-thumbs">{images.slice(0, 9).map((url, position) => (
                <button aria-label={`Photo ${position + 1}`} aria-pressed={position === photo} key={`${url}-${position}`} onClick={() => setPhoto(position)} type="button">
                  <Image alt="" height={60} src={url} unoptimized width={48} /><span>{position + 1}</span>
                </button>
              ))}</div>
            ) : null}
          </div>
          <div className="fast-review-facts">
            <p className={`fast-review-label ${current.looksRight ? "is-ready" : "is-unsure"}`}>{current.looksRight ? "Looks right" : "Unsure"}</p>
            <p className="fast-review-why">{current.why}</p>
            <h2>{current.listingTitle}</h2>
            <p className="fast-review-price">{money(draft?.price ?? current.soldPrice, draft?.currency ?? current.soldCurrency)}</p>
            <dl>
              <div><dt>RAR edition</dt><dd>{current.editionLabel}{current.editionDetail ? <small>{current.editionDetail}</small> : null}</dd></div>
              <div><dt>Sold</dt><dd>{(draft?.soldAt ?? current.soldAt)?.slice(0, 10) ?? "Unknown"}</dd></div>
              <div><dt>Copy</dt><dd>{draft?.grading === "graded" ? `Graded · ${draft.gradingCompany} ${draft.gradeLabel}` : "Raw / ungraded"}</dd></div>
            </dl>
            <p className="fast-review-source"><a href={current.sourceListingUrl} rel="noopener noreferrer" target="_blank">Original eBay listing ↗</a> <span>(O)</span></p>
            <div className="fast-review-actions">
              <button className="is-approve" disabled={saving || !current.looksRight} onClick={() => void decide(true)} type="button">{saving ? "Saving…" : "Approve"} <kbd>V</kbd></button>
              <button className="is-deny" disabled={saving} onClick={() => void decide(false)} type="button">Deny <kbd>D</kbd></button>
              <button disabled={saving || index >= queue.length - 1} onClick={() => setIndex((value) => value + 1)} type="button">Skip <kbd>→</kbd></button>
              {!current.looksRight ? <Link href={`/price-coverage?edition=${current.editionId}`}>Full review</Link> : null}
            </div>
            {error ? <p className="coverage-review-error" role="alert">{error}</p> : null}
            <p className="fast-review-keys">V approve · D deny · → / ← next / back · 1–9 photos · O open listing</p>
          </div>
        </article>
      )}
    </section>
  );
}
