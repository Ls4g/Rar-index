"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { OutcomeRow } from "@/components/ListingOutcomesPanel";
import { useStaffReviewer } from "@/lib/useStaffReviewer";
import MoveEditionControl from "@/components/MoveEditionControl";
import { outcomeIsBestOffer } from "@/lib/outcomeSaleConfirmation";
import { isMultiCopyListing, purchaseHistoryUrl } from "@/lib/multiCopyListing";

// Fast review: the sales inbox one card at a time, keyboard first.
//
// RAR has already done the legwork on every card here: eBay confirmed the
// listing sold, the price and date agree, it was one copy, and nothing in the
// title conflicts with the RAR edition. "Looks right" cards can be approved
// with one key. "Unsure" cards say why; the reviewer can still verify one
// here, through a drop-down that asks for exactly what the doubt needs (copy
// type, and the sold price when RAR has none) and records it through the same
// confirm_sale path the full review used. The approval itself is still the person's click: the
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

// The currency an eBay site shows prices in, from the listing link, so a
// price typed off ebay.co.uk isn't saved as dollars by default.
function siteCurrency(url: string | null | undefined) {
  const host = (() => { try { return new URL(url ?? "").hostname; } catch { return ""; } })();
  if (/ebay\.co\.uk$/.test(host)) return "GBP";
  if (/ebay\.(?:de|fr|it|es|ie|nl|at|be)$/.test(host)) return "EUR";
  if (/ebay\.ca$/.test(host)) return "CAD";
  if (/ebay\.com\.au$/.test(host)) return "AUD";
  if (/ebay\.com$/.test(host)) return "USD";
  return null;
}

// The listing says one language and the RAR edition is the other: the most
// common wrong call in fast review (obi'd Japanese copies landing on English
// editions and the reverse). Title words only, so it warns, never decides.
const SAYS_JAPANESE = /(japan|japanese|\bjp\b|\bobi\b|jump comics|日本|ジャンプ|集英社|講談社|小学館)/i;
const SAYS_ENGLISH = /(english|\bviz\b|dark horse|kodansha comics|yen press|\bvertical\b|del rey|tokyopop|seven seas)/i;
export function languageClash(editionLabel: string, listingTitle: string) {
  const editionJapanese = /\bJapanese\b/.test(editionLabel);
  const editionEnglish = /\bEnglish\b/.test(editionLabel);
  const saysJapanese = SAYS_JAPANESE.test(listingTitle);
  const saysEnglish = SAYS_ENGLISH.test(listingTitle);
  if (editionEnglish && saysJapanese && !saysEnglish) return "The listing looks Japanese, but this RAR edition is English.";
  if (editionJapanese && saysEnglish && !saysJapanese) return "The listing looks English, but this RAR edition is Japanese.";
  return null;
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
  const [typedPrice, setTypedPrice] = useState("");
  const [typedFee, setTypedFee] = useState("");
  const priceInput = useRef<HTMLInputElement>(null);
  // One drop-down at a time under the card: verify an unsure one, look at
  // the details, or move it to another edition.
  const [panel, setPanel] = useState<"" | "verify" | "details" | "move">("");
  const togglePanel = useCallback((next: "verify" | "details" | "move") => setPanel((open) => open === next ? "" : next), []);
  const [verify, setVerify] = useState({ total: "", fee: "", currency: "USD", soldAt: "", grading: "", company: "", grade: "", printing: "", printNumber: "", proof: -1, proofLink: "" });
  const [zoom, setZoom] = useState(false);
  const [notice, setNotice] = useState("");
  // A language clash needs a second, deliberate approve.
  const [clashAcknowledged, setClashAcknowledged] = useState(false);
  // This session's decisions, newest first, so a wrong call can be undone.
  type Done = { row: FastReviewRow; kind: "approved" | "denied"; observationId: string | null; undone?: "reopened" | "unverified" };
  const [history, setHistory] = useState<Done[]>([]);
  const [undoing, setUndoing] = useState("");
  const remember = useCallback((row: FastReviewRow, kind: Done["kind"], observationId: string | null) => {
    setHistory((list) => [{ row, kind, observationId }, ...list].slice(0, 15));
  }, []);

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
  // Older leads' eBay checks didn't keep the photo list; the listing's own
  // main photo is still better than none.
  const clash = current ? languageClash(current.editionLabel, current.listingTitle) : null;
  const clashGate = useCallback(() => {
    if (!clash || clashAcknowledged) return false;
    setClashAcknowledged(true);
    setError(`${clash} Press approve again to approve it anyway, or E to move it to the right edition.`);
    return true;
  }, [clash, clashAcknowledged]);
  const images = current?.preparedSale?.imageUrls?.length ? current.preparedSale.imageUrls : current?.imageUrl ? [current.imageUrl] : [];

  useEffect(() => {
    setPhoto(0); setError(""); setTypedPrice(""); setTypedFee(""); setPanel(""); setClashAcknowledged(false);
    const prepared = current?.preparedSale;
    setVerify({
      total: "", fee: "",
      currency: current?.soldCurrency ?? prepared?.currency ?? current?.currency ?? siteCurrency(current?.sourceListingUrl) ?? "USD",
      soldAt: (current?.soldAt ?? prepared?.soldAt ?? current?.scheduledEndAt ?? "").slice(0, 10),
      grading: prepared?.grading ?? "", company: prepared?.gradingCompany ?? "", grade: prepared?.gradeLabel ?? "",
      printing: "", printNumber: "", proof: -1, proofLink: "",
    });
    setZoom(false);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current?.id]);
  useEffect(() => { if (index > 0 && index >= queue.length) setIndex(Math.max(0, queue.length - 1)); }, [index, queue.length]);

  const decide = useCallback(async (approve: boolean) => {
    if (!current || saving) return;
    if (approve && clashGate()) return;
    if (approve && current.needsPrice) { priceInput.current?.focus(); return; }
    if (approve && !current.looksRight) { setPanel("verify"); return; }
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
      const result = await response.json().catch(() => ({})) as { error?: string; observationId?: string };
      if (!response.ok || result.error) throw new Error(result.error ?? "The decision could not be saved.");
      remember(current, approve ? "approved" : "denied", result.observationId ?? null);
      setRows((all) => all.filter((row) => row.id !== current.id));
      setTally((counts) => approve ? { ...counts, approved: counts.approved + 1 } : { ...counts, denied: counts.denied + 1 });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "The decision could not be saved.");
    } finally {
      setSaving(false);
    }
  }, [clashGate, current, remember, reviewer, saving]);

  // Best Offer: the person reads the price off eBay's sold page. RAR records it
  // with their initials (the existing record-best-offer-price audit), then asks
  // the server to approve, which re-runs every check against eBay's record and
  // refuses a price above the advertised one.
  const savePrice = useCallback(async () => {
    if (!current || !current.needsPrice || saving) return;
    if (clashGate()) return;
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
    if (!draftNow?.currency || !draftNow.soldAt) { setError("RAR is missing the eBay currency or sold date for this listing. Use “Verify anyway” and type them."); return; }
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
      const approved = await approve.json().catch(() => ({})) as { error?: string; observationId?: string };
      if (!approve.ok || approved.error) {
        // The price is saved; the sale now waits in the ordinary inbox.
        const message = approved.error ?? "The sale could not be approved.";
        setRows((all) => all.map((row) => row.id === current.id ? { ...row, needsPrice: false, status: "sold_candidate", soldPrice: itemPrice, soldCurrency: draftNow.currency, soldAt: draftNow.soldAt, why: `Price saved, but not approved: ${message}` } : row));
        throw new Error(`Price saved, but not approved: ${message}`);
      }
      remember(current, "approved", approved.observationId ?? null);
      setRows((all) => all.filter((row) => row.id !== current.id));
      setTally((counts) => ({ ...counts, approved: counts.approved + 1 }));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "The price could not be saved.");
    } finally {
      setSaving(false);
    }
  }, [clashGate, current, remember, reviewer, saving, typedFee, typedPrice]);

  // An unsure card, verified by the person anyway. When RAR has no paid
  // amount yet, the price they read off eBay's sold page is recorded first
  // (the same audited record-* actions the full review used), then the sale is
  // confirmed with their copy-type choice through confirm_sale. The server
  // refuses anything that is not a sold candidate with a working source.
  const hasPrice = Boolean(current && current.status === "sold_candidate" && current.soldPrice !== null && current.soldCurrency && current.soldAt);
  const verifyAnyway = useCallback(async () => {
    if (!current || saving) return;
    if (clashGate()) return;
    if (!reviewer.trim()) { setError("Add your initials first."); return; }
    if (verify.grading !== "raw" && verify.grading !== "graded") { setError("Choose raw or graded."); return; }
    if (verify.grading === "graded" && (!verify.company.trim() || !verify.grade.trim())) { setError("Add the grading company and grade."); return; }
    const proofUrl = verify.proofLink.trim() || (verify.proof >= 0 ? images[verify.proof] ?? "" : "");
    if (verify.proofLink.trim() && !/^https:\/\/\S+$/i.test(verify.proofLink.trim())) { setError("The proof link must start with https://"); return; }
    if (verify.printing === "first" && !proofUrl) { setError("Pick the photo that shows the copyright page."); return; }
    if (verify.printing === "later" && !(Number(verify.printNumber) > 1)) { setError("Type which printing it is, e.g. 3."); return; }
    setSaving(true);
    setError("");
    try {
      if (!hasPrice) {
        const total = Number(verify.total.replace(/[^0-9.]/g, ""));
        const fee = verify.fee.trim() ? Number(verify.fee.replace(/[^0-9.]/g, "")) : 0;
        if (!Number.isFinite(total) || total <= 0) throw new Error("Type the price eBay's sold page shows.");
        if (!Number.isFinite(fee) || fee < 0 || fee >= total) throw new Error("The Buyer Protection fee must be less than the price shown.");
        if (!/^\d{4}-\d{2}-\d{2}$/.test(verify.soldAt)) throw new Error("Add the sold date eBay shows.");
        const bestOffer = outcomeIsBestOffer(current.buyingFormat, current.listingTitle);
        const record = await fetch("/api/listing-outcomes", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: bestOffer ? "record-best-offer-price" : "record-observed-sale", outcomeId: current.id, reviewer: reviewer.trim(),
            displayedTotal: total, buyerProtectionFee: fee, soldCurrency: verify.currency, soldAt: verify.soldAt,
            notes: "Typed in fast review from the eBay sold page." }),
        });
        const recorded = await record.json().catch(() => ({})) as { error?: string };
        if (!record.ok || recorded.error) throw new Error(recorded.error ?? "The price could not be saved.");
        const itemPrice = Math.round((total - fee) * 100) / 100;
        setRows((all) => all.map((row) => row.id === current.id ? { ...row, status: "sold_candidate", soldPrice: itemPrice, soldCurrency: verify.currency, soldAt: verify.soldAt } : row));
      }
      const response = await fetch("/api/listing-outcomes", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ outcomeId: current.id, decision: "confirm_sale", reviewer: reviewer.trim(),
          humanConfirmed: true, grading: verify.grading, gradingCompany: verify.company.trim(), gradeLabel: verify.grade.trim(),
          notes: `Verified in fast review despite: ${current.why}` }),
      });
      const result = await response.json().catch(() => ({})) as { error?: string; observationId?: string };
      if (!response.ok || result.error) throw new Error(hasPrice ? (result.error ?? "The sale could not be verified.") : `Price saved, but not verified: ${result.error ?? "the sale could not be verified."}`);
      // Printing is its own audited decision on the new sale, with the
      // listing's own copyright-page photo as the proof link.
      if (verify.printing && result.observationId) {
        const printed = await fetch("/api/print-classification", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ observationId: result.observationId, reviewer: reviewer.trim(),
            classification: verify.printing === "first" ? "first_print_proven" : "known_later_print",
            proofUrl: proofUrl || undefined, printingNumber: verify.printing === "later" ? Number(verify.printNumber) : undefined,
            notes: `Read off the listing's copyright-page photo in fast review (${current.sourceListingUrl}).` }),
        }).then((r) => r.json().catch(() => ({})) as Promise<{ error?: string }>).catch(() => ({ error: "network error" }));
        setNotice(printed.error
          ? `Sale verified, but the printing was not saved (${printed.error}). It shows as "printing not identified".`
          : `Sale verified as ${verify.printing === "first" ? "a proven 1st print" : `printing ${verify.printNumber}`}.`);
      }
      remember(current, "approved", result.observationId ?? null);
      setRows((all) => all.filter((row) => row.id !== current.id));
      setTally((counts) => ({ ...counts, approved: counts.approved + 1 }));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "The sale could not be verified.");
    } finally {
      setSaving(false);
    }
  }, [clashGate, current, hasPrice, images, remember, reviewer, saving, verify]);

  // Undo one of this session's decisions. A deny puts the listing back in the
  // queue as it was. An approval sends the sale back to "needs review" through
  // the ordinary review route, so it stops counting at once; it can then be
  // moved to the right edition below and verified again from Decisions.
  const undo = useCallback(async (entry: Done) => {
    if (undoing || entry.undone) return;
    if (!reviewer.trim()) { setError("Add your initials first."); return; }
    setUndoing(entry.row.id);
    setError("");
    try {
      if (entry.kind === "denied") {
        const response = await fetch("/api/listing-outcomes", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "undo-dismiss", outcomeId: entry.row.id, previousStatus: entry.row.status, reviewer: reviewer.trim() }),
        });
        const result = await response.json().catch(() => ({})) as { error?: string };
        if (!response.ok || result.error) throw new Error(result.error ?? "The deny could not be undone.");
        setRows((all) => [entry.row, ...all.filter((row) => row.id !== entry.row.id)]);
        setSeries(""); setIndex(0);
        setTally((counts) => ({ ...counts, denied: Math.max(0, counts.denied - 1) }));
        setHistory((list) => list.map((item) => item === entry ? { ...item, undone: "reopened" } : item));
        setNotice("Deny undone: the listing is back at the front of the queue.");
      } else {
        if (!entry.observationId) throw new Error("RAR did not return this sale's id. Undo it from Decisions instead.");
        const response = await fetch("/api/review", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "undo-verification", observationId: entry.observationId, reviewer: reviewer.trim(), notes: "Approval undone in fast review: wrong call, to be checked or moved." }),
        });
        const result = await response.json().catch(() => ({})) as { error?: string };
        if (!response.ok || result.error) throw new Error(result.error ?? "The approval could not be undone.");
        setTally((counts) => ({ ...counts, approved: Math.max(0, counts.approved - 1) }));
        setHistory((list) => list.map((item) => item === entry ? { ...item, undone: "unverified" } : item));
        setNotice("Approval undone: the sale no longer counts. Move it to the right edition below if needed, then verify it in Decisions.");
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "That could not be undone.");
    } finally {
      setUndoing("");
    }
  }, [reviewer, undoing]);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT" || target.isContentEditable)) return;
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      const key = event.key.toLowerCase();
      if (key === "escape") { if (zoom) setZoom(false); else setPanel(""); return; }
      if (key === "u" && history[0] && !history[0].undone) { event.preventDefault(); void undo(history[0]); return; }
      if (key === "e" && current) { event.preventDefault(); togglePanel("move"); return; }
      if (key === "i" && current) { event.preventDefault(); togglePanel("details"); return; }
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
      else if (key === "h" && current && isMultiCopyListing(current.buyingFormat)) {
        const history = purchaseHistoryUrl(current.sourceListingUrl);
        if (history) { event.preventDefault(); window.open(history, "_blank", "noopener,noreferrer"); }
      }
      else if (/^[1-9]$/.test(key) && Number(key) <= images.length) { event.preventDefault(); setPhoto(Number(key) - 1); }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [decide, queue.length, current, images.length, togglePanel, zoom, history, undo]);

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

      {history.length ? (
        <details className="fast-review-recent">
          <summary>This session&apos;s decisions ({history.length}) · <kbd>U</kbd> undoes the last one</summary>
          <ol>
            {history.map((entry, position) => (
              <li key={`${entry.row.id}-${position}`}>
                <span className={entry.kind === "approved" ? "is-approved" : "is-denied"}>{entry.kind === "approved" ? "Approved" : "Denied"}</span>
                <b>{entry.row.editionLabel}</b>
                <small>{entry.row.listingTitle}</small>
                {entry.undone === "reopened" ? <em>Undone: back in the queue</em>
                  : entry.undone === "unverified" ? <em>Undone: needs review</em>
                  : <button disabled={Boolean(undoing)} onClick={() => void undo(entry)} type="button">{undoing === entry.row.id ? "Undoing…" : "Undo"}</button>}
                {entry.undone === "unverified" && entry.observationId ? (
                  <MoveEditionControl currentLabel={entry.row.editionLabel} id={entry.observationId} kind="observation" reviewer={reviewer} series={entry.row.seriesLabel}
                    onMoved={(label) => setNotice(`Moved to ${label}. Verify it in Decisions → Sales.`)} />
                ) : null}
              </li>
            ))}
          </ol>
        </details>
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
              <button aria-label="Enlarge photo" className="fast-review-zoom-open" onClick={() => setZoom(true)} type="button">
                <Image alt={`Listing photo ${photo + 1} of ${images.length}`} height={420} src={images[Math.min(photo, images.length - 1)]} unoptimized width={340} />
              </button>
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
          {zoom && images.length ? (
            <div aria-label="Enlarged photo" aria-modal="true" className="fast-review-zoom" onClick={() => setZoom(false)} role="dialog">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img alt={`Listing photo ${photo + 1}, enlarged`} src={images[Math.min(photo, images.length - 1)]} />
              <span>{photo + 1} / {images.length} · press 1–9 for another photo · click or Esc to close</span>
            </div>
          ) : null}
          <div className="fast-review-facts">
            <p className={`fast-review-label ${current.looksRight ? "is-ready" : current.needsPrice ? "is-price" : "is-unsure"}`}>{current.looksRight ? "Looks right" : current.needsPrice ? "Best Offer · type the price" : "Unsure"}</p>
            {clash ? <p className="fast-review-clash" role="alert"><b>Check the language.</b> {clash}</p> : null}
            <p className="fast-review-why">{current.why}</p>
            {isMultiCopyListing(current.buyingFormat) && purchaseHistoryUrl(current.sourceListingUrl)
              ? <a className="fast-review-history" href={purchaseHistoryUrl(current.sourceListingUrl) ?? undefined} rel="noopener noreferrer" target="_blank">Open purchase history ↗ <small>(H)</small></a>
              : null}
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
              {current.needsPrice ? null : current.looksRight
                ? <button className="is-approve" disabled={saving} onClick={() => void decide(true)} type="button">{saving ? "Saving…" : "Approve"} <kbd>V</kbd></button>
                : <button aria-expanded={panel === "verify"} className="is-approve-anyway" disabled={saving} onClick={() => togglePanel("verify")} type="button">Verify anyway ▾ <kbd>V</kbd></button>}
              <button className="is-deny" disabled={saving} onClick={() => void decide(false)} type="button">Deny <kbd>D</kbd></button>
              <button disabled={saving || index >= queue.length - 1} onClick={() => setIndex((value) => value + 1)} type="button">Skip <kbd>→</kbd></button>
            </div>
            <div className="fast-review-more">
              <button aria-expanded={panel === "details"} onClick={() => togglePanel("details")} type="button">Details {panel === "details" ? "▴" : "▾"} <kbd>I</kbd></button>
              <button aria-expanded={panel === "move"} onClick={() => togglePanel("move")} type="button">Wrong volume or edition? {panel === "move" ? "▴" : "▾"} <kbd>E</kbd></button>
            </div>

            {panel === "verify" && !current.looksRight && !current.needsPrice ? (
              <form className="fast-review-panel" onSubmit={(event) => { event.preventDefault(); void verifyAnyway(); }}>
                <p className="fast-review-panel-lead">RAR wasn&apos;t sure: <b>{current.why}</b> Open the listing (O) and check it yourself.</p>
                {!hasPrice ? (
                  <div className="fast-review-fields">
                    <label>Price eBay shows<input inputMode="decimal" onChange={(event) => setVerify((v) => ({ ...v, total: event.target.value }))} placeholder="0.00" value={verify.total} /></label>
                    <label>Buyer Protection fee<input inputMode="decimal" onChange={(event) => setVerify((v) => ({ ...v, fee: event.target.value }))} placeholder="0.00 if none" value={verify.fee} /></label>
                    <label>Currency<select onChange={(event) => setVerify((v) => ({ ...v, currency: event.target.value }))} value={verify.currency}>{["USD", "GBP", "EUR", "CAD", "AUD", "JPY"].map((code) => <option key={code}>{code}</option>)}</select></label>
                    <label>Sold on<input onChange={(event) => setVerify((v) => ({ ...v, soldAt: event.target.value }))} type="date" value={verify.soldAt} /></label>
                  </div>
                ) : <p className="fast-review-panel-price">Sold for {money(current.soldPrice, current.soldCurrency)} on {current.soldAt?.slice(0, 10)}</p>}
                <div className="fast-review-copy" role="radiogroup" aria-label="Copy type">
                  {(["raw", "graded"] as const).map((kind) => (
                    <button aria-checked={verify.grading === kind} key={kind} onClick={() => setVerify((v) => ({ ...v, grading: kind }))} role="radio" type="button">{kind === "raw" ? "Raw copy" : "Graded"}</button>
                  ))}
                  {verify.grading === "graded" ? <>
                    <input aria-label="Grading company" onChange={(event) => setVerify((v) => ({ ...v, company: event.target.value }))} placeholder="Company, e.g. CGC" value={verify.company} />
                    <input aria-label="Grade" onChange={(event) => setVerify((v) => ({ ...v, grade: event.target.value }))} placeholder="Grade, e.g. 9.8" value={verify.grade} />
                  </> : null}
                </div>
                <div className="fast-review-copy" role="radiogroup" aria-label="Printing">
                  {([["", "Printing not checked"], ["first", "1st print"], ["later", "Later print"]] as const).map(([key, label]) => (
                    <button aria-checked={verify.printing === key} key={key || "none"} onClick={() => setVerify((v) => ({ ...v, printing: key, proof: key && v.proof < 0 ? photo : v.proof }))} role="radio" type="button">{label}</button>
                  ))}
                  {verify.printing === "later" ? <input aria-label="Which printing" inputMode="numeric" onChange={(event) => setVerify((v) => ({ ...v, printNumber: event.target.value }))} placeholder="Printing no., e.g. 3" value={verify.printNumber} /> : null}
                </div>
                {verify.printing ? (
                  <div className="fast-review-proof">
                    <p>Which photo shows the copyright page (奥付)? Click the big photo to read it.</p>
                    <div className="fast-review-thumbs">{images.slice(0, 9).map((url, position) => (
                      <button aria-label={`Use photo ${position + 1} as proof`} aria-pressed={verify.proof === position} key={`${url}-proof-${position}`} onClick={() => { setVerify((v) => ({ ...v, proof: position })); setPhoto(position); }} type="button">
                        <Image alt="" height={60} src={url} unoptimized width={48} /><span>{position + 1}</span>
                      </button>
                    ))}</div>
                    <input aria-label="Proof photo link" className="fast-review-proof-link" onChange={(event) => setVerify((v) => ({ ...v, proofLink: event.target.value }))} placeholder="Or paste the photo's link (right-click it on eBay → Copy image address)" value={verify.proofLink} />
                  </div>
                ) : null}
                <button className="is-approve" disabled={saving} type="submit">{saving ? "Verifying…" : "Verify sale"}</button>
                <small>This confirms it sold, it is this exact edition, and the price is for one copy excluding delivery.{verify.printing ? " The chosen photo is saved as the printing proof." : ""}</small>
              </form>
            ) : null}

            {panel === "details" ? (
              <div className="fast-review-panel fast-review-details">
                <dl>
                  <div><dt>Listing title</dt><dd>{current.listingTitle}</dd></div>
                  {(draft?.itemSpecifics ?? []).filter((spec) => /isbn|publisher|language|format|edition|volume|author|title/i.test(spec.name)).slice(0, 8).map((spec) => (
                    <div key={spec.name}><dt>{spec.name}</dt><dd>{spec.values.join(", ")}</dd></div>
                  ))}
                  <div><dt>Listing type</dt><dd>{current.buyingFormat?.replaceAll("_", " ").toLowerCase() ?? "—"}{current.bidCount !== null ? ` · ${current.bidCount} bids` : ""}</dd></div>
                  {current.matchConflicts.length ? <div><dt>Conflicts</dt><dd>{current.matchConflicts.join("; ")}</dd></div> : null}
                  {current.matchReasons.length ? <div><dt>Match signals</dt><dd>{current.matchReasons.join(" · ")}</dd></div> : null}
                  {current.checks[0] ? <div><dt>eBay check</dt><dd>{current.checks[0].checkedAt.slice(0, 10)} · {current.checks[0].detail ?? current.checks[0].state}</dd></div> : null}
                </dl>
                <Link href={`/edition/${current.editionId}`} rel="noopener noreferrer" target="_blank">Open the RAR edition ↗</Link>
              </div>
            ) : null}

            {panel === "move" ? (
              <div className="fast-review-panel">
                <MoveEditionControl autoOpen currentLabel={current.editionLabel} id={current.id} kind="outcome" reviewer={reviewer}
                  series={current.seriesLabel}
                  onMoved={(label) => {
                    setRows((all) => all.filter((row) => row.id !== current.id));
                    setNotice(`Moved to ${label}. RAR re-checks it against that edition; it comes back here if it still needs a decision.`);
                    setPanel("");
                    router.refresh();
                  }} />
              </div>
            ) : null}
            {error ? <p className="coverage-review-error" role="alert">{error}</p> : null}
            <p className="fast-review-keys">{current.needsPrice ? "O open listing · F use advertised price · V type price · Enter save & approve · Esc leave the box · D deny · I details · E move edition · → next" : current.looksRight ? "V approve · D deny · I details · E move edition · → / ← next / back · 1–9 photos · O open listing" : "V verify anyway · D deny · I details · E move edition · Esc close · → / ← next / back O open listing"}</p>
          </div>
        </article>
      )}
    </section>
  );
}
