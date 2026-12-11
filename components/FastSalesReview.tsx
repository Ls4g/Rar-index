"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { OutcomeRow } from "@/components/ListingOutcomesPanel";
import { useStaffReviewer } from "@/lib/useStaffReviewer";
import MoveEditionControl from "@/components/MoveEditionControl";

// Fast review: the sales inbox one card at a time, keyboard first.
//
// RAR has already done the legwork on every card here: eBay confirmed the
// listing sold, the price and date agree, it was one copy, and nothing in the
// title conflicts with the RAR edition. "Looks right" cards can be approved
// with one key; "Unsure" cards say why, and can only be denied here or opened
// in the full review. The approval itself is still the person's click: the
// server rebuilds the sale from eBay's own record and refuses anything that is
// no longer ready, exactly as the existing Approve button does.

export type FastReviewRow = OutcomeRow & { seriesKey: string; seriesLabel: string; looksRight: boolean; needsPrice: boolean; why: string };

function money(value: number | null, currency: string | null) {
  if (value === null || !currency) return "Price unavailable";
  try { return new Intl.NumberFormat("en-GB", { style: "currency", currency }).format(value); }
  catch { return `${currency} ${value.toFixed(2)}`; }
}

// Looks right first, then Best Offer (needs the price typed), then unsure.
const rank = (row: FastReviewRow) => row.looksRight ? 0 : row.needsPrice ? 1 : 2;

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
  const [typedPrice, setTypedPrice] = useState("");
  const [typedFee, setTypedFee] = useState("");
  const priceInput = useRef<HTMLInputElement>(null);
  const [moving, setMoving] = useState(false);
  const [fullOpen, setFullOpen] = useState(false);
  const [notice, setNotice] = useState("");

  // After a move the server re-checks the finding against its new edition;
  // take the refreshed rows rather than guess what the checks will say.
  useEffect(() => { setRows(initialRows); }, [initialRows]);

  const seriesChips = useMemo(() => {
    const counts = new Map<string, { label: string; ready: number; total: number }>();
    for (const row of rows) {
      const entry = counts.get(row.seriesKey) ?? { label: row.seriesLabel, ready: 0, total: 0 };
      entry.total += 1;
      if (row.looksRight || row.needsPrice) entry.ready += 1;
      counts.set(row.seriesKey, entry);
    }
    return [...counts.entries()].sort((a, b) => b[1].ready - a[1].ready || b[1].total - a[1].total || a[1].label.localeCompare(b[1].label));
  }, [rows]);

  // "Looks right" first, then unsure; within each, by series then volume order as loaded.
  const queue = useMemo(() => rows
    .filter((row) => !series || row.seriesKey === series)
    .sort((a, b) => rank(a) - rank(b) || a.seriesLabel.localeCompare(b.seriesLabel)), [rows, series]);
  const current = queue[Math.min(index, Math.max(0, queue.length - 1))] ?? null;
  const images = current?.preparedSale?.imageUrls ?? [];

  useEffect(() => { setPhoto(0); setError(""); setTypedPrice(""); setTypedFee(""); setMoving(false); setFullOpen(false); }, [current?.id]);
  useEffect(() => { if (index > 0 && index >= queue.length) setIndex(Math.max(0, queue.length - 1)); }, [index, queue.length]);

  const decide = useCallback(async (approve: boolean) => {
    if (!current || saving) return;
    if (approve && current.needsPrice) { priceInput.current?.focus(); return; }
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

  // Best Offer: the person reads the price off eBay's sold page. RAR records it
  // with their initials (the existing record-best-offer-price audit), then asks
  // the server to approve, which re-runs every check against eBay's record and
  // refuses a price above the advertised one.
  const savePrice = useCallback(async () => {
    if (!current || !current.needsPrice || saving) return;
    const draftNow = current.preparedSale;
    const total = Number(typedPrice.replace(/[^0-9.]/g, ""));
    const fee = typedFee.trim() ? Number(typedFee.replace(/[^0-9.]/g, "")) : 0;
    if (!reviewer.trim()) { setError("Add your initials first."); return; }
    if (!Number.isFinite(total) || total <= 0) { setError("Type the price the eBay sold page shows."); return; }
    if (!Number.isFinite(fee) || fee < 0 || fee >= total) { setError("The Buyer Protection fee must be less than the price shown."); return; }
    const itemPrice = Math.round((total - fee) * 100) / 100;
    if (draftNow?.listPrice && itemPrice > draftNow.listPrice + 0.005) {
      setError(`That is above the advertised ${draftNow.currency} ${draftNow.listPrice.toFixed(2)}. Check the page again.`); return;
    }
    if (!draftNow?.currency || !draftNow.soldAt) { setError("RAR is missing the eBay currency or sold date for this listing. Use the full review."); return; }
    setSaving(true);
    setError("");
    try {
      const record = await fetch("/api/listing-outcomes", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "record-best-offer-price", outcomeId: current.id, reviewer: reviewer.trim(),
          displayedTotal: total, buyerProtectionFee: fee, soldCurrency: draftNow.currency, soldAt: draftNow.soldAt,
          notes: "Typed in fast review from the eBay sold page." }),
      });
      const recorded = await record.json().catch(() => ({})) as { error?: string };
      if (!record.ok || recorded.error) throw new Error(recorded.error ?? "The price could not be saved.");
      const approve = await fetch("/api/listing-outcomes", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "approve-prepared-sale", outcomeId: current.id, reviewer: reviewer.trim() }),
      });
      const approved = await approve.json().catch(() => ({})) as { error?: string };
      if (!approve.ok || approved.error) {
        // The price is saved; the sale now waits in the ordinary inbox.
        const message = approved.error ?? "The sale could not be approved.";
        setRows((all) => all.map((row) => row.id === current.id ? { ...row, needsPrice: false, why: `Price saved, but not approved: ${message}` } : row));
        throw new Error(`Price saved, but not approved: ${message}`);
      }
      setRows((all) => all.filter((row) => row.id !== current.id));
      setTally((counts) => ({ ...counts, approved: counts.approved + 1 }));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "The price could not be saved.");
    } finally {
      setSaving(false);
    }
  }, [current, reviewer, saving, typedFee, typedPrice]);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT" || target.isContentEditable)) return;
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      const key = event.key.toLowerCase();
      if (key === "e" && current) { event.preventDefault(); setMoving(true); return; }
      if (key === "r" && current && !current.looksRight) { event.preventDefault(); setFullOpen((open) => !open); return; }
      if (key === "v" && current?.needsPrice) { event.preventDefault(); priceInput.current?.focus(); }
      else if (key === "f" && current?.needsPrice && current.preparedSale?.listPrice) {
        // Many Best Offer-enabled listings sold at the advertised price. Fill
        // it in, but leave Enter to the person who has checked the page.
        event.preventDefault();
        setTypedPrice(current.preparedSale.listPrice.toFixed(2));
        priceInput.current?.focus();
      }
      else if (key === "v") { event.preventDefault(); void decide(true); }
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
          {notice ? <p className="fast-review-notice" role="status">{notice}</p> : null}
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
        <article className={`fast-review-card ${current.looksRight ? "is-ready" : current.needsPrice ? "is-price" : "is-unsure"}`}>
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
            <p className={`fast-review-label ${current.looksRight ? "is-ready" : current.needsPrice ? "is-price" : "is-unsure"}`}>{current.looksRight ? "Looks right" : current.needsPrice ? "Best Offer · type the price" : "Unsure"}</p>
            <p className="fast-review-why">{current.why}</p>
            <h2>{current.listingTitle}</h2>
            {current.needsPrice ? (
              <form className="fast-review-pricebox" onSubmit={(event) => { event.preventDefault(); void savePrice(); }}>
                <label>Price eBay&apos;s sold page shows ({draft?.currency ?? "?"})
                  <input inputMode="decimal" onChange={(event) => setTypedPrice(event.target.value)} onKeyDown={(event) => { if (event.key === "Escape") event.currentTarget.blur(); }} placeholder={draft?.listPrice ? `≤ ${draft.listPrice.toFixed(2)}` : "0.00"} ref={priceInput} value={typedPrice} />
                </label>
                <label>Buyer Protection fee in it, if shown
                  <input inputMode="decimal" onChange={(event) => setTypedFee(event.target.value)} placeholder="0.00" value={typedFee} />
                </label>
                <button className="is-approve" disabled={saving || !typedPrice.trim()} type="submit">{saving ? "Saving…" : "Save price & approve"} <kbd>Enter</kbd></button>
                {draft?.listPrice ? <button className="is-fill" disabled={saving} onClick={() => { setTypedPrice(draft.listPrice!.toFixed(2)); priceInput.current?.focus(); }} type="button">Use advertised {draft.listPrice.toFixed(2)} <kbd>F</kbd></button> : null}
                <small>Advertised at {money(draft?.listPrice ?? null, draft?.currency ?? null)}. Type only what the page shows; RAR refuses a price above the advertised one.</small>
              </form>
            ) : <p className="fast-review-price">{money(draft?.price ?? current.soldPrice, draft?.currency ?? current.soldCurrency)}</p>}
            <dl>
              <div><dt>RAR edition</dt><dd>{current.editionLabel}{current.editionDetail ? <small>{current.editionDetail}</small> : null}</dd></div>
              <div><dt>Sold</dt><dd>{(draft?.soldAt ?? current.soldAt)?.slice(0, 10) ?? "Unknown"}</dd></div>
              <div><dt>Copy</dt><dd>{draft?.grading === "graded" ? `Graded · ${draft.gradingCompany} ${draft.gradeLabel}` : "Raw / ungraded"}</dd></div>
            </dl>
            <p className="fast-review-source"><a href={current.sourceListingUrl} rel="noopener noreferrer" target="_blank">Original eBay listing ↗</a> <span>(O)</span></p>
            <div className="fast-review-actions">
              {current.needsPrice ? null : <button className="is-approve" disabled={saving || !current.looksRight} onClick={() => void decide(true)} type="button">{saving ? "Saving…" : "Approve"} <kbd>V</kbd></button>}
              <button className="is-deny" disabled={saving} onClick={() => void decide(false)} type="button">Deny <kbd>D</kbd></button>
              <button disabled={saving || index >= queue.length - 1} onClick={() => setIndex((value) => value + 1)} type="button">Skip <kbd>→</kbd></button>
              {!current.looksRight ? <button aria-expanded={fullOpen} className="fast-review-full-toggle" onClick={() => setFullOpen((open) => !open)} type="button">{fullOpen ? "Hide full review" : "Full review"} <kbd>R</kbd></button> : null}
            </div>
            {moving ? (
              <MoveEditionControl autoOpen currentLabel={current.editionLabel} id={current.id} kind="outcome" reviewer={reviewer}
                series={current.seriesLabel}
                onMoved={(label) => {
                  setRows((all) => all.filter((row) => row.id !== current.id));
                  setNotice(`Moved to ${label}. RAR re-checks it against that edition; it comes back here if it still needs a decision.`);
                  setMoving(false);
                  router.refresh();
                }} />
            ) : <button className="move-edition-open" onClick={() => setMoving(true)} type="button">Wrong edition? Move it <kbd>E</kbd></button>}
            {error ? <p className="coverage-review-error" role="alert">{error}</p> : null}
            {fullOpen ? (
              // The edition's full review, opened on this listing, inside Fast
              // review so the reviewer never leaves the queue. Decisions made
              // in it are picked up by "Done" (a refresh drops settled rows).
              <div className="fast-review-full">
                <iframe src={`/price-coverage?edition=${current.editionId}&outcome=${current.id}&embed=1`} title={`Full review: ${current.listingTitle}`} />
                <div className="fast-review-full-actions">
                  <button onClick={() => { setFullOpen(false); router.refresh(); }} type="button">Done, back to Fast review</button>
                  <Link href={`/price-coverage?edition=${current.editionId}&outcome=${current.id}`} rel="noopener noreferrer" target="_blank">Open in a new tab ↗</Link>
                </div>
              </div>
            ) : null}
            <p className="fast-review-keys">{current.needsPrice ? "O open listing · F use advertised price · V type price · Enter save & approve · Esc leave the box · D deny · E move edition · → next" : "V approve · D deny · E move edition · R full review · → / ← next / back · 1–9 photos · O open listing"}</p>
          </div>
        </article>
      )}
    </section>
  );
}
