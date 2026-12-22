"use client";

import { useMemo, useState, type Dispatch, type SetStateAction } from "react";
import { useRouter } from "next/navigation";
import { decisionsFor, sharedDecisionsFor } from "@/lib/listingOutcomeDecisions";
import {
  classifyListingOutcome,
  dismissalDecision,
  dismissalNotes,
  type DismissalReason,
  type OutcomeQueue,
} from "@/lib/listingOutcomeTriage";
import type { OutcomeSort, OutcomeView } from "@/lib/outcomeBrowsing";
import OutcomeSaleConfirmationForm from "@/components/OutcomeSaleConfirmationForm";
import { outcomeIsBestOffer, type OutcomeSaleConfirmation } from "@/lib/outcomeSaleConfirmation";
import { useStaffReviewer } from "@/lib/useStaffReviewer";
import MoveEditionControl from "@/components/MoveEditionControl";
import { assessOutcomeConfidence } from "@/lib/listingOutcomeConfidence";
import type { StaffPageSignal } from "@/lib/listingPageEvidence";
import type { ApifyReviewDraft } from "@/lib/apifyReviewDraft";
import type { PreparedSaleDecision } from "@/lib/preparedSaleDecision";

export type OutcomeRow = {
  id: string;
  externalId: string;
  status: string;
  editionLabel: string;
  editionDetail?: string;
  editionId: string;
  series?: string | null;
  profileId: string | null;
  listingTitle: string;
  imageUrl: string | null;
  sourceListingUrl: string;
  askingPrice: number | null;
  currency: string | null;
  soldPrice: number | null;
  soldCurrency: string | null;
  soldAt: string | null;
  apifyDraft?: ApifyReviewDraft | null;
  preparedSale?: PreparedSaleDecision | null;
  buyingFormat: string | null;
  bidCount: number | null;
  scheduledEndAt: string | null;
  firstSeenAt: string;
  lastSeenAt: string;
  outcomeReason: string | null;
  outcomeProvider: string | null;
  matchScore: number | null;
  matchConfidence: string | null;
  matchReasons: string[];
  matchConflicts: string[];
  checkAttempts: number;
  nextCheckAt: string | null;
  lastError: string | null;
  reviewedBy: string | null;
  observationId: string | null;
  checks: Array<{ provider: string; attempt: number; httpStatus: number | null; state: string | null; detail: string | null; checkedAt: string }>;
};

export type OutcomeCapability = { provider: string; available: boolean; canConfirmSales: boolean; detail: string };

const QUEUES: Array<{ key: OutcomeQueue; label: string }> = [
  { key: "worth_checking", label: "Worth checking" },
  { key: "best_offer", label: "Best Offer" },
  { key: "high_value", label: "High value" },
  { key: "conflict", label: "Edition conflicts" },
  { key: "graded", label: "Graded" },
  { key: "lot", label: "Lots / sets" },
  { key: "parked", label: "Parked" },
  { key: "all", label: "All unresolved" },
];

const DISMISSAL_REASONS: Array<{ key: DismissalReason; label: string }> = [
  { key: "", label: "No reason selected" },
  { key: "unsold", label: "It did not sell" },
  { key: "wrong_edition", label: "Wrong edition" },
  { key: "not_enough_evidence", label: "Not enough evidence" },
  { key: "graded", label: "Graded listing" },
  { key: "lot", label: "Lot or multi-volume listing" },
];

function plainStatus(row: OutcomeRow, now = new Date()) {
  switch (row.status) {
    case "sold_candidate": return { label: "Possible sale", help: "Completed-sale details are present. Confirm that the source is this exact RAR edition." };
    case "ended_pending_check": {
      const suppliedEndPassed = Boolean(row.scheduledEndAt && Date.parse(row.scheduledEndAt) <= now.getTime());
      return suppliedEndPassed
        ? { label: "End time passed", help: "eBay supplied an end time that has passed. Check the page to learn whether it sold." }
        : { label: "Needs status check", help: "Scout has not seen this listing recently. It may still be live; RAR has not classified it as ended." };
    }
    case "ambiguous": return { label: "Outcome unclear", help: "RAR found incomplete or conflicting evidence." };
    case "inaccessible": return { label: "Could not be checked", help: "eBay no longer provides enough information to determine the outcome." };
    case "active": return { label: "Still live", help: "This listing remains under observation and creates no sale evidence." };
    case "unsold": return { label: "Did not sell", help: "This listing has been classified as unsold." };
    case "review_complete": return { label: "Review complete", help: "A staff decision has already been recorded." };
    default: return { label: row.status.replaceAll("_", " "), help: "Review the listing information below." };
  }
}

function money(value: number | null, currency: string | null) {
  if (value === null || !currency) return "Not reported";
  return new Intl.NumberFormat("en-GB", { style: "currency", currency, currencyDisplay: "narrowSymbol", maximumFractionDigits: 2 }).format(value);
}

function when(value: string | null) {
  if (!value) return "—";
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Europe/London" }).format(new Date(value));
}

/**
 * The reviewer's filters live in the URL, not in this component.
 *
 * Every outcome has to be reachable, and there are more of them than can be
 * sent to a browser at once, so the server classifies and counts the whole
 * table and sends one page of it. Filtering here instead would filter a single
 * page and call it a total -- which is how 1506 listings became unreachable
 * while the tab counts still looked plausible.
 */
export default function ListingOutcomesPanel({
  rows, capabilities, counts, renderedAt,
  view, queue, sort, search,
  page, pageCount, pageSize, firstIndex, lastIndex, total,
  viewCounts, queueCounts,
  focusOutcomeId = null, focusMissing = false, focusRedirected = false,
  basePath = "/price-coverage", showFilters = true,
}: {
  rows: OutcomeRow[];
  capabilities: OutcomeCapability[];
  counts: Record<string, number | string | null>;
  renderedAt: string;
  view: OutcomeView;
  queue: OutcomeQueue;
  sort: OutcomeSort;
  search: string;
  page: number;
  pageCount: number;
  pageSize: number;
  firstIndex: number;
  lastIndex: number;
  total: number;
  viewCounts: Record<OutcomeView, number>;
  queueCounts: Record<OutcomeQueue, number>;
  // Set when arriving from the Decisions page, which sends a single listing
  // here to have its sale price recorded. The server serves the tab, queue and
  // page that actually contain it, so the link cannot land on a page without
  // the listing it was about.
  focusOutcomeId?: string | null;
  focusMissing?: boolean;
  focusRedirected?: boolean;
  // Where this panel's own links point back to, so it can be mounted under a
  // page other than the one it was written for.
  basePath?: string;
  // The eight queue tabs and three view tabs exist to make 2,945 listings
  // navigable. Showing one edition's handful of listings needs none of them,
  // and a row of mostly-zero tabs over four rows is the confusion this page
  // was rebuilt to remove. The decision controls are unaffected.
  showFilters?: boolean;
}) {
  const focusRow = focusOutcomeId ? rows.find((row) => row.id === focusOutcomeId) ?? null : null;
  const router = useRouter();
  const [reviewer, setReviewer] = useStaffReviewer();
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [dismissReasons, setDismissReasons] = useState<Record<string, DismissalReason>>({});
  const [dismissOpen, setDismissOpen] = useState<Set<string>>(new Set());
  const [expanded, setExpanded] = useState<Set<string>>(() => (focusRow ? new Set([focusRow.id]) : new Set()));
  const [saving, setSaving] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [running, setRunning] = useState(false);
  const [testingEbay, setTestingEbay] = useState(false);
  const [searchDraft, setSearchDraft] = useState(search);
  const [saleInputs, setSaleInputs] = useState<Record<string, { displayedTotal: string; buyerProtectionFee: string; currency: string; soldAt: string; confirmed: boolean }>>({});
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [bulkNote, setBulkNote] = useState("");
  const [bulkDismissReason, setBulkDismissReason] = useState<DismissalReason>("");
  const [bulkSaving, setBulkSaving] = useState(false);

  const canConfirmSales = capabilities.some((capability) => capability.canConfirmSales);
  const triageNow = useMemo(() => new Date(renderedAt), [renderedAt]);

  /**
   * Move to a different slice of the queue. Changing what is being looked at
   * drops the page number and the selection, because neither means anything
   * against a different set of rows, and a stale "select all" could otherwise
   * carry a decision onto listings the reviewer never saw.
   */
  function go(changes: Record<string, string | number | null>, keepPage = false) {
    const next = new URLSearchParams();
    const base: Record<string, string> = { view, queue, sort, q: search, page: String(page) };
    for (const [key, value] of Object.entries(base)) if (value) next.set(key, value);
    if (!keepPage) next.delete("page");
    for (const [key, value] of Object.entries(changes)) {
      if (value === null || value === "") next.delete(key);
      else next.set(key, String(value));
    }
    // The focused listing has been served; keeping it in the URL would drag
    // every later click back to its tab and page.
    next.delete("outcome");
    setSelected(new Set());
    router.push(`${basePath}${next.size ? `?${next}` : ""}`);
  }

  const selectable = view !== "finished";
  const selectableRows = selectable ? rows : [];
  const selectedRows = rows.filter((row) => selected.has(row.id));
  const sharedDecisions = sharedDecisionsFor(selectedRows);
  const canBulkWatch = sharedDecisions.some((decision) => decision.key === "keep_watching");
  const canBulkMarkUnsolved = sharedDecisions.some((decision) => decision.key === "mark_unsold");
  const nextCheck = typeof counts.watch_next_check_at === "string" ? counts.watch_next_check_at : null;
  const checkOverdue = nextCheck ? Date.parse(nextCheck) < Date.parse(renderedAt) : false;

  function toggleSet(setter: Dispatch<SetStateAction<Set<string>>>, id: string) {
    setter((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  }

  function toggleSelectAllVisible() {
    setSelected((current) => {
      const ids = selectableRows.map((row) => row.id);
      const allSelected = ids.length > 0 && ids.every((id) => current.has(id));
      const next = new Set(current);
      for (const id of ids) { if (allSelected) next.delete(id); else next.add(id); }
      return next;
    });
  }

  async function decideSelected(decision: string, decisionNotes = bulkNote) {
    if (!reviewer.trim()) { setMessage("Add your name or initials first."); return; }
    if (!selectedRows.length) return;
    setBulkSaving(true);
    setMessage("");
    try {
      const response = await fetch("/api/listing-outcomes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "bulk-decide", outcomeIds: selectedRows.map((row) => row.id), decision, reviewer, notes: decisionNotes }),
      });
      const result = await response.json() as { error?: string; saved?: number; savedIds?: string[]; failed?: number; failures?: Array<{ outcomeId: string; error: string }> };
      if (!response.ok) { setMessage(result.error ?? "The decisions could not be saved."); return; }
      const savedIds = new Set(result.savedIds ?? []);
      setSelected((current) => new Set([...current].filter((id) => !savedIds.has(id))));
      if (!result.failed) {
        setBulkNote("");
        setBulkDismissReason("");
        setMessage(`Saved ${result.saved} listing${result.saved === 1 ? "" : "s"}.`);
      } else {
        setMessage(`Saved ${result.saved}. ${result.failed} could not be saved and remain selected — ${result.failures?.[0]?.error ?? "try again or review them individually."}`);
      }
      router.refresh();
    } catch {
      setMessage("The decisions could not be saved. Check the connection and try again.");
    } finally {
      setBulkSaving(false);
    }
  }

  async function runPipeline() {
    setRunning(true);
    setMessage("");
    try {
      const response = await fetch("/api/listing-outcomes", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "run" }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "The pipeline could not run.");
      const checks = result.checks ?? {};
      setMessage(`Watching ${result.captured?.captured ?? 0} new · ${result.promoted ?? 0} queued for status checks · ${checks.checked ?? 0} checked · ${checks.soldCandidates ?? 0} sold candidates · ${checks.unsold ?? 0} unsold · ${checks.ambiguous ?? 0} ambiguous · ${checks.inaccessible ?? 0} inaccessible.${checks.errors?.length ? ` First error: ${checks.errors[0]}` : ""}`);
      router.refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "The pipeline could not run.");
    } finally {
      setRunning(false);
    }
  }

  async function decide(outcomeId: string, decision: string, decisionNotes?: string, confirmation?: OutcomeSaleConfirmation) {
    if (!reviewer.trim()) { setMessage("Add your name or initials first."); return; }
    setSaving(`${outcomeId}:${decision}`);
    setMessage("");
    try {
      const response = await fetch("/api/listing-outcomes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...confirmation, outcomeId, decision, reviewer, notes: decisionNotes ?? notes[outcomeId] ?? "" }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "The decision could not be saved.");
      setMessage(decision === "confirm_sale"
        ? "Sale created and verified in one step. It is now in the catalogue evidence."
        : decision === "keep_watching"
          ? "Listing returned to the watch queue. No sale evidence was created."
          : "Decision saved.");
      setDismissOpen((current) => { const next = new Set(current); next.delete(outcomeId); return next; });
      router.refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "The decision could not be saved.");
    } finally {
      setSaving(null);
    }
  }

  async function dismiss(row: OutcomeRow) {
    const reason = dismissReasons[row.id] ?? "";
    await decide(row.id, dismissalDecision(reason), dismissalNotes(reason, notes[row.id] ?? ""));
  }

  async function testEbayUserAccess() {
    setTestingEbay(true);
    setMessage("");
    try {
      const response = await fetch("/api/listing-outcomes", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "test-ebay-user-access" }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "The eBay account test failed.");
      setMessage(`eBay account test: ${result.state}. ${result.detail}`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "The eBay account test failed.");
    } finally {
      setTestingEbay(false);
    }
  }

  /**
   * Record what a listing sold for, from a human who opened the page.
   *
   * eBay's sold page now discloses Best Offer prices. The prominent total can
   * include a viewer-specific Buyer Protection fee, so RAR records both
   * visible numbers and subtracts the fee on the server before saving.
   */
  async function recordSalePrice(row: OutcomeRow, isBestOffer: boolean) {
    if (!reviewer.trim()) { setMessage("Add your name or initials first."); return; }
    const input = saleInputs[row.id] ?? { displayedTotal: "", buyerProtectionFee: "", currency: row.currency ?? "USD", soldAt: "", confirmed: false };
    if (!input.confirmed) {
      setMessage("Confirm that you opened this exact eBay listing and that the page visibly marks it as sold.");
      return;
    }
    setSaving(`${row.id}:sale-price`);
    setMessage("");
    try {
      const response = await fetch("/api/listing-outcomes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: isBestOffer ? "record-best-offer-price" : "record-observed-sale",
          outcomeId: row.id, reviewer, notes: notes[row.id] ?? "",
          displayedTotal: Number(input.displayedTotal),
          buyerProtectionFee: input.buyerProtectionFee.trim() ? Number(input.buyerProtectionFee) : 0,
          soldCurrency: input.currency,
          soldAt: input.soldAt,
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "The sale price could not be saved.");
      setMessage("Saved as a sold candidate. Check it is the exact edition, then verify it to publish it.");
      router.refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "The sale price could not be saved.");
    } finally {
      setSaving(null);
    }
  }

  async function recordPageSignal(row: OutcomeRow, pageSignal: StaffPageSignal) {
    if (!reviewer.trim()) { setMessage("Add your name or initials first."); return; }
    setSaving(`${row.id}:page-signal`);
    setMessage("");
    try {
      const response = await fetch("/api/listing-outcomes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "record-page-signal", outcomeId: row.id, reviewer, pageSignal }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "The eBay page signal could not be saved.");
      setMessage(pageSignal === "green_sold"
        ? "Green sold evidence saved. Exact price and date are still needed before this can become a sale."
        : pageSignal === "red_ended"
          ? "Ended without sale recorded. No price evidence was created."
          : pageSignal === "still_live"
            ? "Still live and returned to the watch queue."
            : "Unclear page recorded and safely parked.");
      router.refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "The eBay page signal could not be saved.");
    } finally {
      setSaving(null);
    }
  }

  return (
    <section className="listing-outcomes">
      <div className="section-intro">
        <p className="eyebrow">Watch to sale</p>
        <h1>Review only what matters</h1>
        <p className="section-copy">RAR prioritises outcomes where your judgement can create trustworthy evidence. Everything uncertain remains available without crowding the main inbox.</p>
      </div>

      <div className="outcome-workspace-summary" aria-label="Listing outcome summary">
        <div className="is-attention"><strong>{queueCounts.worth_checking}</strong><span>Worth checking</span></div>
        <div><strong>{queueCounts.parked}</strong><span>Safely parked</span></div>
        <div><strong>{counts.watch_listings_active ?? 0}</strong><span>Still being watched</span></div>
        <div><strong>{counts.watch_confirmed_sales ?? 0}</strong><span>Sales confirmed</span></div>
        {/* Removed from the queue without producing a sale. Shown apart so
            the confirmed figure above counts sales only. */}
        {counts.watch_dismissed !== undefined ? <div><strong>{counts.watch_dismissed ?? 0}</strong><span>Removed, no sale</span></div> : null}
      </div>
      {nextCheck ? <p className={`outcome-next-check${checkOverdue ? " is-overdue" : ""}`}>{checkOverdue ? "Outcome check overdue since" : "Next outcome check due"} {when(nextCheck)}.</p> : null}

      <div className={`outcome-reviewer-panel${reviewer.trim() ? " is-ready" : ""}`}>
        <div><strong>Reviewer</strong><p>Enter this once. Every decision remains attributable.</p></div>
        <label htmlFor="outcome-reviewer">Name or initials</label>
        <input id="outcome-reviewer" onChange={(event) => setReviewer(event.target.value)} placeholder="Example: SP" value={reviewer} />
        <span>{reviewer.trim() ? `Ready — recording decisions as ${reviewer.trim()}.` : "Required before saving decisions."}</span>
      </div>
      {message ? <p className="outcome-message" role="status">{message}</p> : null}

      {focusMissing ? <p className="outcome-message" role="alert">That listing no longer exists, so it could not be opened. The queue below is unfiltered.</p> : null}
      {focusRedirected && focusRow ? <p className="outcome-message" role="status">Opened <b>{focusRow.listingTitle}</b> on page {page} of the {view === "attention" ? "review" : view} queue.</p> : null}

      {showFilters ? (
        <div className="outcome-view-tabs" role="tablist" aria-label="Listing outcome views">
          {([["attention", "Needs review", viewCounts.attention], ["watching", "Still watching", viewCounts.watching], ["finished", "Finished", viewCounts.finished]] as Array<[OutcomeView, string, number]>).map(([key, label, count]) => (
            <button aria-selected={view === key} className={view === key ? "is-active" : ""} key={key} onClick={() => go({ view: key })} role="tab" type="button">{label} <span>{count}</span></button>
          ))}
        </div>
      ) : null}

      {showFilters && view === "attention" ? (
        <div className="outcome-triage-tools">
          <div className="outcome-quick-filters" aria-label="Outcome quick filters">
            {QUEUES.map(({ key, label }) => (
              <button className={queue === key ? "is-active" : ""} key={key} onClick={() => go({ queue: key })} type="button">{label} <span>{queueCounts[key]}</span></button>
            ))}
          </div>
          <form className="outcome-search-sort" onSubmit={(event) => { event.preventDefault(); go({ q: searchDraft.trim() || null }); }}>
            <label>Find a listing<input onChange={(event) => setSearchDraft(event.target.value)} placeholder="Title, edition or item number" type="search" value={searchDraft} /></label>
            <button type="submit">Search</button>
            {search ? <button className="is-clear" onClick={() => { setSearchDraft(""); go({ q: null }); }} type="button">Clear</button> : null}
            <label>Order<select onChange={(event) => go({ sort: event.target.value })} value={sort}><option value="priority">Best opportunity first</option><option value="match">Strongest match first</option><option value="newest">Newest first</option></select></label>
          </form>
          {search ? <p className="outcome-parked-note">Searching the whole review queue for <b>{search}</b> — {total} match{total === 1 ? "" : "es"}.</p> : null}
          {queue === "parked" ? <p className="outcome-parked-note">These lack enough outcome evidence, or were machine-detected as graded, lots or possible edition conflicts. They remain searchable and auditable, but no longer dominate your working inbox.</p> : null}
        </div>
      ) : null}

      <details className={`outcome-system-tools${canConfirmSales ? "" : " is-degraded"}`}>
        <summary>{canConfirmSales ? "System status and manual checks" : "System limitation: automatic sale confirmation is unavailable"}</summary>
        <div className="outcome-system-tools-body">
          <p>{canConfirmSales ? "RAR can retrieve completed-sale evidence from an authorised provider." : "RAR can detect that a listing disappeared, but it cannot prove that it sold. Unproven outcomes are parked unless another useful signal makes them worth checking."}</p>
          <ul>{capabilities.map((capability) => <li key={capability.provider}><b>{capability.provider}:</b> {capability.detail}</li>)}</ul>
          <div className="outcome-actions">
            <button className="outcome-run-button" type="button" disabled={running} onClick={runPipeline}>{running ? "Checking listings…" : "Run outcome checks now"}</button>
            <button type="button" className="secondary-action" disabled={testingEbay} onClick={testEbayUserAccess}>{testingEbay ? "Testing…" : "Test eBay connection"}</button>
          </div>
        </div>
      </details>

      <div className="outcome-list-toolbar">
        <p>{total ? <>Showing <strong>{firstIndex}–{lastIndex}</strong> of <strong>{total}</strong> listing{total === 1 ? "" : "s"}</> : <><strong>0</strong> listings in this view</>}</p>
        {rows.length && selectable ? (
          <label className="outcome-select-all"><input checked={selectableRows.length > 0 && selectableRows.every((row) => selected.has(row.id))} onChange={toggleSelectAllVisible} type="checkbox" />Select all {selectableRows.length} on this page{selected.size ? <span> · {selected.size} selected</span> : null}</label>
        ) : null}
      </div>

      {rows.length ? (
        <div className="outcome-list">
          {rows.map((row) => {
            const status = plainStatus(row, triageNow);
            const triage = classifyListingOutcome(row, triageNow);
            const outcomeConfidence = assessOutcomeConfidence(row, triageNow);
            const isExpanded = expanded.has(row.id);
            const isDismissing = dismissOpen.has(row.id);
            const rowDecisions = decisionsFor(row);
            const canKeepWatching = rowDecisions.some((decision) => decision.key === "keep_watching");
            const canConfirm = rowDecisions.some((decision) => decision.key === "confirm_sale");
            const isBestOffer = outcomeIsBestOffer(row.buyingFormat, row.listingTitle);
            // A price can be recorded for anything that has not already been
            // resolved and does not already have one. Previously this was open
            // to Best Offer listings alone, so an ordinary listing a human
            // could see had sold had nowhere to go but "keep watching".
            const canRecordSale = !row.reviewedBy && !canConfirm && !["unsold", "review_complete"].includes(row.status);
            return (
              <article className={`outcome-card status-${row.status}${selected.has(row.id) ? " is-selected" : ""}${isExpanded ? " is-expanded" : ""}`} key={row.id}>
                <div className="outcome-card-head">
                  {selectable ? <input aria-label={`Select ${row.listingTitle}`} checked={selected.has(row.id)} className="outcome-select" onChange={() => toggleSet(setSelected, row.id)} type="checkbox" /> : null}
                  {row.imageUrl ? (
                    /* eslint-disable-next-line @next/next/no-img-element -- marketplace CDN, not a configured next/image host */
                    <img alt="" className="outcome-thumb" loading="lazy" src={row.imageUrl} />
                  ) : <span className="outcome-thumb is-empty" aria-hidden="true">R</span>}
                  <div className="outcome-card-copy">
                    <div className="outcome-card-labels"><span className={`coverage-pill status-${row.status}`}>{status.label}</span><span className="outcome-confidence-pill">Outcome {outcomeConfidence.score}/100</span>{triage.isHighValue ? <span className="outcome-signal">High value</span> : null}{isBestOffer ? <span className="outcome-signal">Best Offer</span> : null}</div>
                    <h3>{row.listingTitle}</h3>
                    <p className="outcome-edition">{row.editionLabel}</p>
                    <p className="outcome-why"><strong>{money(row.soldPrice ?? row.askingPrice, row.soldCurrency ?? row.currency)}</strong><span>Match {row.matchScore ?? "—"}</span><span>{triage.reason}</span></p>
                  </div>
                </div>

                {!row.reviewedBy ? (
                  <div className="outcome-primary-actions">
                    {row.status === "active" ? <a className="outcome-review-button" href={row.sourceListingUrl} rel="noreferrer" target="_blank">Open live listing ↗</a> : <button className="outcome-review-button" onClick={() => toggleSet(setExpanded, row.id)} type="button">{isExpanded ? "Close review" : canConfirm ? "Review sale" : "Check possible sale"}</button>}
                    {canKeepWatching ? <button className="outcome-watch-button" disabled={!reviewer.trim() || Boolean(saving)} onClick={() => void decide(row.id, "keep_watching")} type="button">{saving === `${row.id}:keep_watching` ? "Saving…" : "Keep watching"}</button> : null}
                    <button className="outcome-dismiss-button" onClick={() => toggleSet(setDismissOpen, row.id)} type="button">{isDismissing ? "Cancel dismiss" : "Dismiss"}</button>
                    {row.status === "active" ? <button className="outcome-details-button" onClick={() => toggleSet(setExpanded, row.id)} type="button">{isExpanded ? "Hide details" : "View details"}</button> : null}
                    {row.series ? <MoveEditionControl currentLabel={row.editionLabel} id={row.id} kind="outcome" reviewer={reviewer} series={row.series}
                      onMoved={(label) => { setMessage(`Moved to ${label}.`); router.refresh(); }} /> : null}
                  </div>
                ) : null}

                {isDismissing && !row.reviewedBy ? (
                  <div className="outcome-dismiss-panel">
                    <strong>Dismiss this listing</strong>
                    <p>A reason can help future triage, but it is optional.</p>
                    <label>Reason (optional)<select onChange={(event) => setDismissReasons((current) => ({ ...current, [row.id]: event.target.value as DismissalReason }))} value={dismissReasons[row.id] ?? ""}>{DISMISSAL_REASONS.filter((reason) => reason.key !== "unsold" || rowDecisions.some((decision) => decision.key === "mark_unsold")).map((reason) => <option key={reason.key || "none"} value={reason.key}>{reason.label}</option>)}</select></label>
                    <label>Note (optional)<input onChange={(event) => setNotes((current) => ({ ...current, [row.id]: event.target.value }))} placeholder="Only if something needs saying" value={notes[row.id] ?? ""} /></label>
                    <button className="outcome-dismiss-confirm" disabled={!reviewer.trim() || Boolean(saving)} onClick={() => void dismiss(row)} type="button">{saving?.startsWith(`${row.id}:`) ? "Saving…" : "Dismiss listing"}</button>
                  </div>
                ) : null}

                {isExpanded ? (
                  <div className="outcome-expanded-review">
                    <div className="outcome-human-prompt"><strong>Why it needs you</strong><p>{status.help}</p></div>
                    <div className="outcome-source-links"><a href={row.sourceListingUrl} rel="noreferrer" target="_blank">Open original eBay listing ↗</a><a href={`/edition/${row.editionId}`}>Open RAR edition</a>{row.profileId ? <a href={`/collection-profiles/${row.profileId}`}>Search profile</a> : null}{row.observationId ? <a href={`/review?observation=${row.observationId}`}>Resulting sale</a> : null}</div>
                    <dl className="outcome-facts"><div><dt>Reported sale</dt><dd>{money(row.soldPrice, row.soldCurrency)}</dd></div><div><dt>Sold / scheduled end</dt><dd>{when(row.soldAt ?? row.scheduledEndAt)}</dd></div><div><dt>Asking price when seen</dt><dd>{money(row.askingPrice, row.currency)}</dd></div><div><dt>Edition match</dt><dd>{row.matchScore ?? "—"}{row.matchConfidence ? ` · ${row.matchConfidence}` : ""}</dd></div><div><dt>Sale outcome</dt><dd>{outcomeConfidence.score}/100 · {outcomeConfidence.label}</dd></div></dl>
                    <div className="outcome-confidence-explainer"><strong>{outcomeConfidence.meaning}</strong><span>{outcomeConfidence.signals.join(" · ")}</span></div>
                    {row.outcomeReason ? <p className="outcome-evidence"><b>Evidence:</b> {row.outcomeReason}</p> : null}

                    {!row.reviewedBy && row.status !== "sold_candidate" ? (
                      <div className="outcome-page-signal">
                        <div><strong>What does the eBay page show?</strong><p>Open the original listing, then record the colour and the words together. Colour alone is not used.</p></div>
                        <div className="outcome-page-signal-actions">
                          <button className="is-sold" disabled={Boolean(saving)} onClick={() => void recordPageSignal(row, "green_sold")} type="button">Green + “Sold”</button>
                          <button className="is-ended" disabled={Boolean(saving)} onClick={() => void recordPageSignal(row, "red_ended")} type="button">Red + “Ended”</button>
                          <button className="is-live" disabled={Boolean(saving)} onClick={() => void recordPageSignal(row, "still_live")} type="button">Still live</button>
                          <button disabled={Boolean(saving)} onClick={() => void recordPageSignal(row, "unclear")} type="button">Unclear</button>
                        </div>
                        {saving === `${row.id}:page-signal` ? <span className="outcome-page-signal-saving">Saving observation…</span> : null}
                      </div>
                    ) : null}

                    {canRecordSale ? (
                      <div className="best-offer-corroboration">
                        <div><strong>{isBestOffer ? "It sold — record eBay’s accepted price" : "It sold — record the eBay price"}</strong><p>Copy the total shown on the original sold page. If eBay shows a Buyer Protection fee, add it separately; RAR subtracts it so the chart stores only the item price. No 130point check is needed.</p></div>
                        <div className="best-offer-fields"><label>eBay displayed total<input inputMode="decimal" min="0.01" onChange={(event) => setSaleInputs((current) => ({ ...current, [row.id]: { ...(current[row.id] ?? { buyerProtectionFee: "", currency: row.currency ?? "USD", soldAt: "", confirmed: false }), displayedTotal: event.target.value } }))} placeholder="0.00" step="0.01" type="number" value={saleInputs[row.id]?.displayedTotal ?? ""} /></label><label>Buyer Protection fee <small>0 or blank if none</small><input inputMode="decimal" min="0" onChange={(event) => setSaleInputs((current) => ({ ...current, [row.id]: { ...(current[row.id] ?? { displayedTotal: "", currency: row.currency ?? "USD", soldAt: "", confirmed: false }), buyerProtectionFee: event.target.value } }))} placeholder="0.00" step="0.01" type="number" value={saleInputs[row.id]?.buyerProtectionFee ?? ""} /></label><label>Currency<select onChange={(event) => setSaleInputs((current) => ({ ...current, [row.id]: { ...(current[row.id] ?? { displayedTotal: "", buyerProtectionFee: "", soldAt: "", confirmed: false }), currency: event.target.value } }))} value={saleInputs[row.id]?.currency ?? row.currency ?? "USD"}><option value="USD">USD</option><option value="GBP">GBP</option><option value="EUR">EUR</option><option value="JPY">JPY</option><option value="CAD">CAD</option><option value="AUD">AUD</option></select></label><label>Sale date<input max={new Date().toISOString().slice(0, 10)} onChange={(event) => setSaleInputs((current) => ({ ...current, [row.id]: { ...(current[row.id] ?? { displayedTotal: "", buyerProtectionFee: "", currency: row.currency ?? "USD", confirmed: false }), soldAt: event.target.value } }))} type="date" value={saleInputs[row.id]?.soldAt ?? ""} /></label></div>
                        {Number(saleInputs[row.id]?.displayedTotal) > 0 && Number(saleInputs[row.id]?.buyerProtectionFee || 0) >= 0 && Number(saleInputs[row.id]?.buyerProtectionFee || 0) < Number(saleInputs[row.id]?.displayedTotal) ? <p><b>RAR item price:</b> {money(Math.round((Number(saleInputs[row.id]?.displayedTotal) - Number(saleInputs[row.id]?.buyerProtectionFee || 0) + Number.EPSILON) * 100) / 100, saleInputs[row.id]?.currency ?? row.currency ?? "USD")}</p> : null}
                        <label className="best-offer-confirm"><input checked={saleInputs[row.id]?.confirmed ?? false} onChange={(event) => setSaleInputs((current) => ({ ...current, [row.id]: { ...(current[row.id] ?? { displayedTotal: "", buyerProtectionFee: "", currency: row.currency ?? "USD", soldAt: "" }), confirmed: event.target.checked } }))} type="checkbox" /> I opened this exact eBay listing, confirmed it says “Sold”, and copied the displayed amounts.</label>
                        <button className="catalogue-bulk-approve" disabled={Boolean(saving)} onClick={() => void recordSalePrice(row, isBestOffer)} type="button">{saving === `${row.id}:sale-price` ? "Saving…" : "Save as sold candidate"}</button>
                      </div>
                    ) : null}

                    {canConfirm && !row.reviewedBy ? <>
                      <div className="outcome-confirm-sale"><label>Note (optional)<input onChange={(event) => setNotes((current) => ({ ...current, [row.id]: event.target.value }))} placeholder="Only if something needs saying" value={notes[row.id] ?? ""} /></label><a href={`/add-sale?editionId=${row.editionId}`}>Add sale with printing proof</a></div>
                      <OutcomeSaleConfirmationForm listingTitle={row.listingTitle} buyingFormat={row.buyingFormat} outcomeProvider={row.outcomeProvider} disabled={!reviewer.trim() || Boolean(saving)} saving={saving === `${row.id}:confirm_sale`} onConfirm={(confirmation) => void decide(row.id, "confirm_sale", undefined, confirmation)} />
                    </> : null}

                    <details className="outcome-history"><summary>Technical details and check history ({row.checkAttempts})</summary><dl className="outcome-technical-facts"><div><dt>Listing format</dt><dd>{row.buyingFormat?.replaceAll("_", " ").toLowerCase() ?? "—"}{row.bidCount !== null ? ` · ${row.bidCount} bids` : ""}</dd></div><div><dt>First watched</dt><dd>{when(row.firstSeenAt)}</dd></div><div><dt>Last seen live</dt><dd>{when(row.lastSeenAt)}</dd></div><div><dt>eBay item number</dt><dd>{row.externalId}</dd></div></dl>{row.matchConflicts.length ? <p className="outcome-conflict"><b>Match conflicts:</b> {row.matchConflicts.join("; ")}</p> : null}{row.matchReasons.length ? <p className="outcome-reasons"><b>Match signals:</b> {row.matchReasons.join(" · ")}</p> : null}{row.lastError ? <p className="outcome-conflict"><b>Last system error:</b> {row.lastError}{row.nextCheckAt ? ` · retry ${when(row.nextCheckAt)}` : ""}</p> : null}<ol>{row.checks.map((check) => <li key={`${check.attempt}-${check.checkedAt}`}><b>{when(check.checkedAt)}</b> · {check.provider}{check.httpStatus ? ` · HTTP ${check.httpStatus}` : ""} · {check.state ?? "unknown"} — {check.detail}</li>)}{row.checks.length ? null : <li>No checks recorded yet.</li>}</ol></details>
                  </div>
                ) : null}

                {row.reviewedBy ? <p className="outcome-reviewed">Reviewed by {row.reviewedBy}. A recorded decision is never changed automatically.</p> : null}
              </article>
            );
          })}
        </div>
      ) : (
        <div className="outcome-empty"><strong>{search ? `Nothing in this queue matches "${search}"` : view === "attention" && queue === "worth_checking" ? "Nothing worthwhile needs your decision" : view === "watching" ? "No listings are currently being watched" : view === "finished" ? "No finished decisions yet" : "No listings match this view"}</strong><p>{search ? "Clear the search, or try another tab or queue." : view === "attention" ? "Try another filter, or wait for stronger evidence from the next outcome check." : "Choose another tab or run an outcome check from System status."}</p></div>
      )}

      {pageCount > 1 ? (
        <nav className="outcome-pagination" aria-label="Listing outcome pages">
          <button disabled={page <= 1} onClick={() => go({ page: 1 }, true)} type="button" aria-label="First page">« First</button>
          <button disabled={page <= 1} onClick={() => go({ page: page - 1 }, true)} type="button" aria-label="Previous page">‹ Previous</button>
          <span aria-current="page">Page <strong>{page}</strong> of <strong>{pageCount}</strong></span>
          <button disabled={page >= pageCount} onClick={() => go({ page: page + 1 }, true)} type="button" aria-label="Next page">Next ›</button>
          <button disabled={page >= pageCount} onClick={() => go({ page: pageCount }, true)} type="button" aria-label="Last page">Last »</button>
          <small>{pageSize} per page. Every listing in this queue is reachable from here.</small>
        </nav>
      ) : null}

      {selected.size > 0 ? (
        <div className="scout-bulk-bar outcome-bulk-bar">
          <strong>{selected.size} selected</strong>
          <select aria-label="Optional dismissal reason" onChange={(event) => setBulkDismissReason(event.target.value as DismissalReason)} value={bulkDismissReason}>{DISMISSAL_REASONS.filter((reason) => reason.key !== "unsold" || canBulkMarkUnsolved).map((reason) => <option key={reason.key || "none"} value={reason.key}>{reason.label}</option>)}</select>
          <input onChange={(event) => setBulkNote(event.target.value)} placeholder="Optional note" value={bulkNote} />
          {canBulkWatch ? <button className="is-watch" disabled={bulkSaving || !reviewer.trim()} onClick={() => void decideSelected("keep_watching")} type="button">{bulkSaving ? "Saving…" : "Keep watching"}</button> : null}
          <button className="is-dismiss" disabled={bulkSaving || !reviewer.trim()} onClick={() => void decideSelected(dismissalDecision(bulkDismissReason), dismissalNotes(bulkDismissReason, bulkNote))} type="button">{bulkSaving ? "Saving…" : "Dismiss selected"}</button>
          <button className="is-clear" disabled={bulkSaving} onClick={() => setSelected(new Set())} type="button">Clear</button>
          <small>Dismissal reason and note are optional. Sale verification always stays one listing at a time.</small>
          {!reviewer.trim() ? <small>Add your name above first.</small> : null}
        </div>
      ) : null}
    </section>
  );
}
