"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { editionDescriptor, publisherDisplayName } from "@/lib/editionDisplay";
import { isMatchingPublisherCover, orderCoverChoices, strongestCoverPerEdition } from "@/lib/coverCandidateChoice";
import { useStaffReviewer } from "@/lib/useStaffReviewer";

export type CoverQueueRow = {
  editionId: string;
  title: string | null;
  series: string | null;
  volumeNumber: string | null;
  language: string | null;
  publisher: string | null;
  isbn13: string | null;
  editionStatement: string | null;
  printingNumber: number | null;
  variantName: string | null;
  collectibleType: string | null;
  coverImageUrl: string | null;
  coverSourceUrl: string | null;
  coverSourceName: string | null;
  coverStatus: "missing" | "candidate" | "verified" | "rejected";
  coverVerifiedAt: string | null;
  printingOfEditionId: string | null;
  verifiedSaleCount: number;
  lastScanAt?: string | null;
  lastScanNotes?: string[];
};

export type CoverCandidateRow = {
  id: string;
  editionId: string;
  sourceName: string;
  coverImageUrl: string;
  sourceRecordUrl: string;
  candidateTitle: string | null;
  candidatePublisher: string | null;
  candidateLanguage: string | null;
  candidateIsbn13: string | null;
  matchScore: number;
  matchConfidence: "strong" | "partial";
  matchReasons: string[];
  discoveredAt: string;
};

type Decision = "candidate" | "verified" | "rejected";

const coverLabels: Record<CoverQueueRow["coverStatus"], string> = {
  missing: "Cover pending",
  candidate: "Cover under review",
  rejected: "Cover not confirmed",
  verified: "Verified cover",
};

function coverToneClass(status: CoverQueueRow["coverStatus"]) {
  if (status === "verified") return "coverage-good";
  if (status === "candidate") return "coverage-neutral";
  return "coverage-warning";
}

const decisionOptions: Array<{ value: Decision; label: string; hint: string }> = [
  { value: "candidate", label: "Save as candidate", hint: "Stage a found cover for later confirmation. Never shown publicly." },
  { value: "verified", label: "Verify cover", hint: "Requires an image URL, a source record URL, and a source name — never a marketplace listing photo." },
  { value: "rejected", label: "Reject cover", hint: "This candidate did not match this exact edition." },
];

function canSubmit(decision: Decision, imageUrl: string, sourceUrl: string, sourceName: string, reviewer: string) {
  if (!reviewer.trim()) return false;
  if (decision === "verified") return Boolean(imageUrl.trim() && sourceUrl.trim() && sourceName.trim());
  if (decision === "candidate") return Boolean(imageUrl.trim() || sourceUrl.trim());
  return true;
}

function CoverDecisionForm({ edition, reviewer, onReviewerChange }: { edition: CoverQueueRow; reviewer: string; onReviewerChange: (value: string) => void }) {
  const router = useRouter();
  const [decision, setDecision] = useState<Decision>(edition.coverStatus === "rejected" ? "candidate" : "verified");
  const [imageUrl, setImageUrl] = useState(edition.coverImageUrl ?? "");
  const [sourceUrl, setSourceUrl] = useState(edition.coverSourceUrl ?? "");
  const [sourceName, setSourceName] = useState(edition.coverSourceName ?? "");
  const [notes, setNotes] = useState("");
  const [message, setMessage] = useState("");
  const [saving, setSaving] = useState(false);
  const [previewFailed, setPreviewFailed] = useState(false);

  const ready = canSubmit(decision, imageUrl, sourceUrl, sourceName, reviewer);

  async function submitDecision(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setMessage("");
    try {
      const response = await fetch("/api/cover-review", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          editionId: edition.editionId,
          decision,
          coverImageUrl: imageUrl,
          coverSourceUrl: sourceUrl,
          coverSourceName: sourceName,
          reviewer,
          notes,
        }),
      });
      const result = (await response.json()) as { error?: string };
      if (!response.ok) { setMessage(result.error ?? "The cover decision could not be saved."); return; }
      setMessage("Decision recorded. The queue has been refreshed.");
      setNotes("");
      router.refresh();
    } catch {
      setMessage("The cover decision could not be saved. Check the connection and try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form className="review-decision" onSubmit={submitDecision}>
      <div className="review-decision-heading"><span>Record cover decision</span><small>Marketplace listing photos must never become a catalogue cover — link the publisher or licensed catalogue record instead.</small></div>

      <div className="review-options" role="radiogroup" aria-label={`Cover decision for ${edition.title ?? "this edition"}`}>
        {decisionOptions.map((option) => (
          <label className={decision === option.value ? "selected" : ""} key={option.value}>
            <input checked={decision === option.value} name={`cover-decision-${edition.editionId}`} onChange={() => setDecision(option.value)} type="radio" value={option.value} />
            <strong>{option.label}</strong>
            <small>{option.hint}</small>
          </label>
        ))}
      </div>

      <div className="review-form-fields cover-review-fields">
        <label>Cover image URL<input onChange={(event) => { setImageUrl(event.target.value); setPreviewFailed(false); }} placeholder="https://...jpg" type="url" value={imageUrl} /></label>
        <label>Source record URL<input onChange={(event) => setSourceUrl(event.target.value)} placeholder="Publisher or licensed catalogue page" type="url" value={sourceUrl} /></label>
        <label>Source name<input onChange={(event) => setSourceName(event.target.value)} placeholder="e.g. VIZ official product record" value={sourceName} /></label>
        <label>Reviewer<input onChange={(event) => onReviewerChange(event.target.value)} placeholder="Your name or initials" value={reviewer} /></label>
        <label className="cover-review-note">Review note<textarea onChange={(event) => setNotes(event.target.value)} placeholder="What proves this cover, or why is it rejected?" value={notes} /></label>
      </div>

      {imageUrl.trim() ? (
        <div className="cover-review-preview">
          {previewFailed ? (
            <p className="cover-review-preview-error">This image URL did not load. Check it before verifying.</p>
          ) : (
            // eslint-disable-next-line @next/next/no-img-element
            <img alt="Cover preview" onError={() => setPreviewFailed(true)} onLoad={() => setPreviewFailed(false)} src={imageUrl.trim()} />
          )}
        </div>
      ) : null}

      <div className="review-submit-row">
        <button disabled={saving || !ready} type="submit">{saving ? "Saving…" : "Save decision"}</button>
        {!ready && !saving ? <p className="cover-review-hint">A reviewer name and the URLs required by the selected decision are needed before this can save. The note is optional.</p> : null}
        {message ? <p role="status">{message}</p> : null}
      </div>
    </form>
  );
}

function CoverPreview({ src, alt, onFailure }: { src: string; alt: string; onFailure?: () => void }) {
  const [dimensions, setDimensions] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  return <div className="cover-choice-preview">
    {failed ? <span>Image could not load</span> : (
      // eslint-disable-next-line @next/next/no-img-element -- staff compares external source images
      <img alt={alt} onError={() => { setFailed(true); onFailure?.(); }} onLoad={(event) => {
        setDimensions(`${event.currentTarget.naturalWidth} × ${event.currentTarget.naturalHeight} px`);
      }} src={src} />
    )}
    <small>{failed ? "Do not use this image" : dimensions ?? "Checking image size…"}</small>
  </div>;
}

function CoverAlternativeOption({ candidate, edition, savingId, onSelect }: {
  candidate: CoverCandidateRow; edition: CoverQueueRow; savingId: string | null; onSelect: (candidate: CoverCandidateRow) => void;
}) {
  const [imageFailed, setImageFailed] = useState(false);
  return (
    <article className="cover-replacement-option">
      <span className="cover-replacement-label">Alternative · {candidate.sourceName}{isMatchingPublisherCover(candidate.sourceName, edition.publisher) ? " · Publisher source" : ""}</span>
      <div className="cover-replacement-image"><CoverPreview alt={`Alternative cover from ${candidate.sourceName}`} onFailure={() => setImageFailed(true)} src={candidate.coverImageUrl} /></div>
      <strong>{candidate.candidateTitle ?? edition.title ?? "Untitled cover"}</strong>
      <small>{[candidate.candidatePublisher, candidate.candidateIsbn13].filter(Boolean).join(" · ")}</small>
      <Link href={candidate.sourceRecordUrl} target="_blank" rel="noreferrer">Inspect source record ↗</Link>
      <button disabled={Boolean(savingId) || imageFailed} onClick={() => onSelect(candidate)} type="button">{savingId === candidate.id ? "Saving…" : "Use this cover"}</button>
    </article>
  );
}

function CoverReplacementPanel({ edition, candidates, reviewer }: { edition: CoverQueueRow; candidates: CoverCandidateRow[]; reviewer: string }) {
  const router = useRouter();
  const [finding, setFinding] = useState(false);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [message, setMessage] = useState("");

  async function findAlternatives() {
    setFinding(true);
    setMessage("");
    try {
      const response = await fetch("/api/cover-review/candidates", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ editionId: edition.editionId }),
      });
      const result = await response.json() as { error?: string; editionsScanned?: number; candidatesFound?: number; recentlyChecked?: number; noCandidateReasons?: Array<{ reasons: string[] }> };
      if (!response.ok) { setMessage(result.error ?? "Cover sources could not be checked."); return; }
      setMessage(result.recentlyChecked
        ? "Sources were checked within the last 24 hours. Review the results below or use manual correction."
        : result.candidatesFound
          ? `Found ${result.candidatesFound} possible cover${result.candidatesFound === 1 ? "" : "s"}. Compare each with the current cover below.`
          : `No alternative cover was found. ${result.noCandidateReasons?.[0]?.reasons.join(" · ") ?? ""}`.trim());
      router.refresh();
    } catch {
      setMessage("Cover sources could not be checked. Try again.");
    } finally {
      setFinding(false);
    }
  }

  async function selectCover(candidate: CoverCandidateRow) {
    if (!reviewer.trim()) { setMessage("Enter your reviewer name or initials above first."); return; }
    setSavingId(candidate.id);
    setMessage("");
    try {
      const response = await fetch("/api/cover-review", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          editionId: edition.editionId, candidateId: candidate.id, decision: "verified",
          replaceVerifiedCover: true, expectedCoverImageUrl: edition.coverImageUrl,
          expectedCoverSourceUrl: edition.coverSourceUrl, reviewer,
        }),
      });
      const result = await response.json() as { error?: string };
      if (!response.ok) { setMessage(result.error ?? "The cover could not be replaced."); return; }
      setMessage("Cover replaced and published. The previous cover remains in the review history.");
      router.refresh();
    } catch {
      setMessage("The cover could not be replaced. Try again.");
    } finally {
      setSavingId(null);
    }
  }

  return (
    <section className="cover-replacement">
      <div className="cover-replacement-heading">
        <div><span className="eyebrow">Compare before publishing</span><h4>Choose the best cover</h4><p>Inspect the source and exact edition. Your choice replaces the public image; nothing changes until you press “Use this cover”.</p></div>
        <button disabled={finding || Boolean(savingId) || !edition.isbn13} onClick={() => void findAlternatives()} type="button">{finding ? "Checking sources…" : "Find alternative covers"}</button>
      </div>
      {message ? <p className="cover-replacement-message" role="status">{message}</p> : null}
      <div className="cover-replacement-grid">
        <article className="cover-replacement-option is-current">
          <span className="cover-replacement-label">Current public cover</span>
          <div className="cover-replacement-image">{edition.coverImageUrl ? (
            <CoverPreview alt={`Current cover for ${edition.title ?? "this edition"}`} src={edition.coverImageUrl} />
          ) : <span>No cover image</span>}</div>
          <strong>{edition.coverSourceName ?? "Source not recorded"}</strong>
          {edition.coverSourceUrl ? <Link href={edition.coverSourceUrl} target="_blank" rel="noreferrer">View current source ↗</Link> : null}
          <small>Currently shown on RAR</small>
        </article>
        {orderCoverChoices(candidates.filter((candidate) => candidate.coverImageUrl !== edition.coverImageUrl), edition.publisher).map((candidate) => (
          <CoverAlternativeOption candidate={candidate} edition={edition} key={candidate.id} savingId={savingId} onSelect={(item) => void selectCover(item)} />
        ))}
      </div>
      {!candidates.some((candidate) => candidate.coverImageUrl !== edition.coverImageUrl) ? <p className="cover-candidate-empty">No different cover is waiting. Use “Find alternative covers” or the manual correction below.</p> : null}
    </section>
  );
}

// Every pending candidate on one screen, each beside the record it claims to
// match. A reviewer still decides each one -- ticking is the decision -- but
// comparing a screenful at once is what makes a wrong cover obvious, which
// reviewing them one form at a time actively hides.
function CandidateBulkPanel({ candidates, editionsById, reviewer, onDecided }: {
  candidates: CoverCandidateRow[];
  editionsById: Map<string, CoverQueueRow>;
  reviewer: string;
  onDecided: (ids: string[]) => void;
}) {
  const router = useRouter();
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [failedImages, setFailedImages] = useState<Set<string>>(new Set());
  const [saving, setSaving] = useState<"verified" | "rejected" | null>(null);
  const [banner, setBanner] = useState<{ tone: "error" | "ok"; text: string } | null>(null);

  const visible = candidates.filter((candidate) => editionsById.get(candidate.editionId)?.coverStatus !== "verified" && editionsById.has(candidate.editionId));
  if (!visible.length) return null;

  const byEdition = new Map<string, CoverCandidateRow[]>();
  for (const candidate of visible) byEdition.set(candidate.editionId, [...(byEdition.get(candidate.editionId) ?? []), candidate]);

  function toggle(id: string) {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else {
        const editionId = visible.find((candidate) => candidate.id === id)?.editionId;
        for (const candidate of visible) if (candidate.editionId === editionId) next.delete(candidate.id);
        next.add(id);
      }
      return next;
    });
  }

  async function decideSelected(decision: "verified" | "rejected") {
    if (!reviewer.trim()) { setBanner({ tone: "error", text: "Add your name or initials above before saving." }); return; }
    const ids = [...selected];
    if (!ids.length) { setBanner({ tone: "error", text: "Choose at least one cover first." }); return; }
    setSaving(decision);
    setBanner(null);
    try {
      const response = await fetch("/api/cover-review", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          candidateIds: ids,
          decision,
          reviewer,
          notes: decision === "verified" ? "Exact ISBN and source record reviewed by staff." : "Candidate rejected after exact-edition review.",
        }),
      });
      const result = (await response.json()) as { saved?: number; failed?: Array<{ id: string; error: string }>; error?: string };
      if (result.error && !result.saved) { setBanner({ tone: "error", text: result.error }); return; }
      const failedIds = new Set((result.failed ?? []).map((failure) => failure.id));
      const succeeded = ids.filter((id) => !failedIds.has(id));
      // Removed from view without a server round trip, so a reviewer can see
      // progress through a long queue instead of waiting on a refresh.
      const succeededEditions = new Set(visible.filter((candidate) => succeeded.includes(candidate.id)).map((candidate) => candidate.editionId));
      const decided = decision === "verified"
        ? visible.filter((candidate) => succeededEditions.has(candidate.editionId)).map((candidate) => candidate.id)
        : succeeded;
      onDecided(decided);
      setSelected(new Set(failedIds));
      router.refresh();
      setBanner(failedIds.size
        ? { tone: "error", text: `${succeeded.length} saved. ${failedIds.size} could not be saved and are still selected: ${(result.failed ?? [])[0]?.error ?? ""}` }
        : { tone: "ok", text: `${succeeded.length} candidate${succeeded.length === 1 ? "" : "s"} ${decision === "verified" ? "verified and published" : "rejected"}.` });
    } catch {
      setBanner({ tone: "error", text: "The decisions could not be saved. Check the connection and try again." });
    } finally {
      setSaving(null);
    }
  }

  const strongIds = strongestCoverPerEdition(visible.filter((candidate) => !failedImages.has(candidate.id)),
    new Map([...byEdition.keys()].map((id) => [id, editionsById.get(id)?.publisher ?? null]))).map((candidate) => candidate.id);

  return (
    <section className="cover-bulk-panel">
      <div className="section-intro">
        <p className="eyebrow">Review a screenful at once</p>
        <h2>{byEdition.size} edition{byEdition.size === 1 ? "" : "s"} · {visible.length} cover option{visible.length === 1 ? "" : "s"}</h2>
        <p className="section-copy">Compare each edition’s covers side by side. Choose no more than one per edition, inspect its source and ISBN, then verify or reject. Nothing is published until you decide.</p>
      </div>
      <div className="cover-bulk-actions">
        <button onClick={() => setSelected(new Set(strongIds))} type="button" disabled={!strongIds.length}>Select the best cover for {strongIds.length} edition{strongIds.length === 1 ? "" : "s"} (publisher source first)</button>
        <button onClick={() => setSelected(new Set())} type="button" disabled={!selected.size}>Clear</button>
        <span className="cover-bulk-count">{selected.size} selected</span>
        <button className="cover-bulk-verify" disabled={Boolean(saving) || !selected.size} onClick={() => void decideSelected("verified")} type="button">{saving === "verified" ? "Verifying…" : "Verify selected"}</button>
        <button className="secondary-action" disabled={Boolean(saving) || !selected.size} onClick={() => void decideSelected("rejected")} type="button">{saving === "rejected" ? "Rejecting…" : "Reject selected"}</button>
      </div>
      {banner ? <p className={`cover-bulk-banner ${banner.tone === "error" ? "is-error" : "is-ok"}`} role="status">{banner.text}</p> : null}
      <div className="cover-bulk-grid">
        {[...byEdition].map(([editionId, choices]) => {
          const edition = editionsById.get(editionId)!;
          return <section className="cover-bulk-edition" id={`cover-choice-${editionId}`} key={editionId}>
            <div className="cover-bulk-edition-head"><strong>{edition.title ?? "Untitled edition"}</strong><span>{[edition.series, edition.volumeNumber ? `Vol. ${edition.volumeNumber}` : null, edition.language, publisherDisplayName(edition.publisher), edition.isbn13 ?? "ISBN pending"].filter(Boolean).join(" · ")}</span></div>
            <div className="cover-bulk-choices">{orderCoverChoices(choices, edition.publisher).map((candidate) => {
              const isSelected = selected.has(candidate.id);
              const imageFailed = failedImages.has(candidate.id);
              return <article className={`cover-bulk-item${isSelected ? " is-selected" : ""}`} key={candidate.id}>
                <CoverPreview alt={`Candidate cover for ${edition.title ?? "this edition"} from ${candidate.sourceName}`} onFailure={() => {
                  setFailedImages((current) => new Set([...current, candidate.id]));
                  setSelected((current) => { const next = new Set(current); next.delete(candidate.id); return next; });
                }} src={candidate.coverImageUrl} />
                <div className="cover-bulk-meta">
                  <strong>{candidate.sourceName}{isMatchingPublisherCover(candidate.sourceName, edition.publisher) ? " · Publisher source" : ""}</strong>
                  <span>{candidate.candidateTitle ?? "Title not supplied"}</span>
                  <span>{[candidate.candidatePublisher, candidate.candidateIsbn13].filter(Boolean).join(" · ") || "Publisher / ISBN not supplied"}</span>
                  <em className={candidate.matchConfidence === "strong" ? "is-strong" : ""}>{candidate.matchScore}/100 · {candidate.matchConfidence} match</em>
                  <Link href={candidate.sourceRecordUrl} target="_blank" rel="noreferrer">Inspect source record ↗</Link>
                </div>
                <label className="cover-bulk-select"><input checked={isSelected} disabled={imageFailed} name={`cover-choice-${editionId}`} onChange={() => toggle(candidate.id)} type="checkbox" /> {isSelected ? "Selected for review" : "Choose this cover"}</label>
              </article>;
            })}</div>
          </section>;
        })}
      </div>
    </section>
  );
}

function CoverQueueRowCard({ edition, candidates, reviewer, onReviewerChange, focused = false }: { edition: CoverQueueRow; candidates: CoverCandidateRow[]; reviewer: string; onReviewerChange: (value: string) => void; focused?: boolean }) {
  return (
    <article className="review-card" id={`edition-${edition.editionId}`}>
      <div className="review-card-topline">
        <span>{[edition.series, edition.volumeNumber ? `Vol. ${edition.volumeNumber}` : null, edition.language].filter(Boolean).join(" · ") || "Uncategorised"}</span>
        <span className={`coverage-badge ${coverToneClass(edition.coverStatus)}`}>{coverLabels[edition.coverStatus]}</span>
      </div>
      <div className="review-card-main">
        <div>
          <h3>{edition.title ?? "Untitled edition"}</h3>
          <p className="review-condition">
            {publisherDisplayName(edition.publisher)} · {edition.isbn13 ?? "ISBN pending"} · {editionDescriptor({ edition_statement: edition.editionStatement, printing_number: edition.printingNumber, variant_name: edition.variantName })}
            {edition.printingOfEditionId ? " · printing of another record" : ""}
          </p>
          <p className="review-condition cover-review-sale-count">{edition.verifiedSaleCount} verified sale{edition.verifiedSaleCount === 1 ? "" : "s"}</p>
        </div>
        <Link className="review-source-link" href={`/edition/${edition.editionId}`} target="_blank" rel="noreferrer">Open edition ↗</Link>
      </div>
      {focused && edition.coverStatus === "verified" ? (
        <CoverReplacementPanel edition={edition} candidates={candidates} reviewer={reviewer} />
      ) : candidates.length ? (
        <section className="cover-candidate-results">
          <div className="review-decision-heading"><span>{candidates.length} cover option{candidates.length === 1 ? "" : "s"} found</span><small>Compare this edition’s options together above. Nothing appears publicly before verification.</small></div>
          <a className="cover-candidate-jump" href={`#cover-choice-${edition.editionId}`}>Compare and choose a cover ↑</a>
        </section>
      ) : (
        <div className="cover-candidate-empty">
          {edition.collectibleType === "zasshi" ? (
            <p>Magazine issues have no ISBN, so this book-cover finder cannot check them. An exact-issue image with suitable reuse rights can still be entered below.</p>
          ) : edition.lastScanAt ? (
            <>
              <p>Last checked {new Date(edition.lastScanAt).toLocaleDateString("en-GB")}; no cover is awaiting review.</p>
              {edition.lastScanNotes?.length ? <ul>{edition.lastScanNotes.map((note, index) => <li key={`${index}-${note}`}>{note}</li>)}</ul> : null}
            </>
          ) : <p>Not checked yet. Run the finder above or use manual entry.</p>}
        </div>
      )}
      <details className="cover-manual-review">
        <summary>Manual cover entry or correction</summary>
        <CoverDecisionForm edition={edition} reviewer={reviewer} onReviewerChange={onReviewerChange} />
      </details>
    </article>
  );
}

function CandidateFinder() {
  const router = useRouter();
  const [running, setRunning] = useState(false);
  const [message, setMessage] = useState("");
  const [noCandidateReasons, setNoCandidateReasons] = useState<Array<{ title: string; reasons: string[] }>>([]);

  async function findCandidates() {
    setRunning(true);
    setMessage("");
    setNoCandidateReasons([]);
    try {
      const response = await fetch("/api/cover-review/candidates", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ limit: 20 }),
      });
      const result = (await response.json()) as {
        error?: string;
        editionsScanned?: number;
        candidatesFound?: number;
        candidatesQueued?: number;
        sourceWarnings?: string[];
        providerSummary?: { googleBooks?: string; openLibrary?: string };
        awaitingReview?: number;
        recentlyChecked?: number;
        dueRemaining?: number;
        noCandidateReasons?: Array<{ title: string; reasons: string[] }>;
      };
      if (!response.ok) {
        setMessage(result.error ?? "The candidate search could not run.");
        return;
      }
      const googleNote = result.providerSummary?.googleBooks === "not_configured"
        ? " Google Books was skipped because its API key is not configured; Open Library still ran."
        : result.providerSummary?.googleBooks === "rate_limited"
          ? " Google Books reached its limit and was paused for the rest of this batch; Open Library still ran."
          : "";
      const warningNote = result.sourceWarnings?.length ? ` ${result.sourceWarnings.length} source check${result.sourceWarnings.length === 1 ? "" : "s"} reported a warning.` : "";
      const queueNote = ` ${result.awaitingReview ?? 0} already have candidates for you to review; ${result.recentlyChecked ?? 0} were checked within 24 hours; ${result.dueRemaining ?? 0} remain due.`;
      setNoCandidateReasons(result.noCandidateReasons ?? []);
      setMessage(`Checked ${result.editionsScanned ?? 0} editions. Found ${result.candidatesFound ?? 0} matching covers; ${result.candidatesQueued ?? 0} were new.${queueNote}${googleNote}${warningNote}`);
      router.refresh();
    } catch {
      setMessage("The candidate search could not run. Check the connection and try again.");
    } finally {
      setRunning(false);
    }
  }

  return (
    <section className="cover-candidate-finder">
      <div><p className="eyebrow">Automated research, human approval</p><h2>Find the next cover batch</h2><p>Checks up to 20 exact-ISBN gaps that have no pending candidate and have not been checked in the last 24 hours. Open Library checks both its book record and, if needed, its direct ISBN cover image; Google Books runs when configured. Results stay staff-only until you verify them.</p></div>
      <div>
        <button disabled={running} onClick={findCandidates} type="button">{running ? "Checking sources…" : "Find covers for next 20"}</button>
        {message ? <p role="status">{message}</p> : null}
        {noCandidateReasons.length ? (
          <details className="cover-search-reasons">
            <summary>Why {noCandidateReasons.length} edition{noCandidateReasons.length === 1 ? "" : "s"} found no cover</summary>
            <ul>{noCandidateReasons.map((item, index) => <li key={`${index}-${item.title}`}><strong>{item.title}</strong><span>{item.reasons.join(" · ")}</span></li>)}</ul>
          </details>
        ) : null}
      </div>
    </section>
  );
}

// Approved covers that came from Open Library or Google Books, re-checked
// against the publisher sources added since. The current cover stays public;
// each edition is either switched to the publisher image or kept as it is.
function CoverUpgradeSection({ upgrade, reviewer }: {
  upgrade: { rows: CoverQueueRow[]; candidates: CoverCandidateRow[]; due: number };
  reviewer: string;
}) {
  const router = useRouter();
  const [running, setRunning] = useState(false);
  const [keeping, setKeeping] = useState<string | null>(null);
  const [message, setMessage] = useState("");

  async function checkNext() {
    setRunning(true);
    setMessage("");
    try {
      const response = await fetch("/api/cover-review/candidates", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "upgrade", limit: 10 }),
      });
      const result = await response.json() as { error?: string; editionsScanned?: number; editionsWithBetterCover?: number; dueRemaining?: number; retryLater?: number; failedSources?: Record<string, number>; sampleError?: string | null };
      if (!response.ok) { setMessage(result.error ?? "Published covers could not be checked."); return; }
      setMessage(`Checked ${result.editionsScanned ?? 0} published covers; ${result.editionsWithBetterCover ?? 0} have a publisher image to compare.${result.retryLater ? ` ${result.retryLater} hit a source that didn't answer (${Object.entries(result.failedSources ?? {}).map(([name, count]) => `${name} ×${count}`).join(", ") || "unknown"}) and will be retried later.${result.sampleError ? ` First error: ${result.sampleError}` : ""}` : ""} ${result.dueRemaining ?? 0} still to check.`);
      router.refresh();
    } catch {
      setMessage("Published covers could not be checked. Check the connection and try again.");
    } finally {
      setRunning(false);
    }
  }

  async function keepCurrent(edition: CoverQueueRow, ids: string[]) {
    if (!reviewer.trim()) { setMessage("Enter your reviewer name or initials above first."); return; }
    setKeeping(edition.editionId);
    setMessage("");
    try {
      const response = await fetch("/api/cover-review", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ candidateIds: ids, decision: "rejected", reviewer, notes: "Kept the current cover after comparing it with the publisher image." }),
      });
      const result = await response.json() as { error?: string; saved?: number };
      if (!response.ok && !result.saved) { setMessage(result.error ?? "The decision could not be saved."); return; }
      router.refresh();
    } catch {
      setMessage("The decision could not be saved. Try again.");
    } finally {
      setKeeping(null);
    }
  }

  if (!upgrade.rows.length && !upgrade.due) return null;
  return (
    <section className="review-list-section cover-upgrade-section">
      <div className="section-intro">
        <p className="eyebrow">Published covers</p>
        <h2>Better covers found</h2>
        <p className="section-copy">These editions show a cover approved from Open Library or Google Books before their publisher&rsquo;s own source was added. Compare each with the publisher image and choose one. The current cover stays public until you do.</p>
      </div>
      {upgrade.due ? (
        <div className="cover-candidate-finder">
          <div><p>{upgrade.due} published cover{upgrade.due === 1 ? "" : "s"} not yet checked against the publisher sources.</p></div>
          <div>
            <button disabled={running} onClick={() => void checkNext()} type="button">{running ? "Checking sources…" : "Check next 10 published covers"}</button>
          </div>
        </div>
      ) : null}
      {message ? <p className="cover-replacement-message" role="status">{message}</p> : null}
      {upgrade.rows.length ? (
        <div className="review-list">
          {upgrade.rows.map((edition) => {
            const choices = upgrade.candidates.filter((candidate) => candidate.editionId === edition.editionId);
            return <article className="review-card" id={`upgrade-${edition.editionId}`} key={edition.editionId}>
              <div className="review-card-topline">
                <span>{[edition.series, edition.volumeNumber ? `Vol. ${edition.volumeNumber}` : null, edition.language].filter(Boolean).join(" · ")}</span>
                <span>{publisherDisplayName(edition.publisher)} · {edition.isbn13}</span>
              </div>
              <CoverReplacementPanel edition={edition} candidates={choices} reviewer={reviewer} />
              <button className="secondary-action cover-upgrade-keep" disabled={keeping === edition.editionId} onClick={() => void keepCurrent(edition, choices.map((candidate) => candidate.id))} type="button">
                {keeping === edition.editionId ? "Saving…" : "Keep current cover"}
              </button>
            </article>;
          })}
        </div>
      ) : null}
    </section>
  );
}

export default function CoverReviewClient({ rows, focusedRow, candidates, upgrade }: { rows: CoverQueueRow[]; focusedRow: CoverQueueRow | null; candidates: CoverCandidateRow[]; upgrade?: { rows: CoverQueueRow[]; candidates: CoverCandidateRow[]; due: number } }) {
  const [reviewer, setReviewer] = useStaffReviewer();
  const [series, setSeries] = useState("all");
  const [language, setLanguage] = useState("all");
  const [publisher, setPublisher] = useState("all");
  const [status, setStatus] = useState("all");
  const [onlyWithSales, setOnlyWithSales] = useState(false);
  const [onlyWithCandidates, setOnlyWithCandidates] = useState(false);
  // Decided in this session. Kept here rather than refetching so a long queue
  // visibly shrinks as it is worked through.
  const [decidedIds, setDecidedIds] = useState<Set<string>>(new Set());

  const liveCandidates = useMemo(() => candidates.filter((candidate) => !decidedIds.has(candidate.id)), [candidates, decidedIds]);
  const editionsById = useMemo(() => {
    const mapped = new Map(rows.map((row) => [row.editionId, row]));
    if (focusedRow && focusedRow.coverStatus !== "verified") mapped.set(focusedRow.editionId, focusedRow);
    return mapped;
  }, [rows, focusedRow]);

  const candidatesByEdition = useMemo(() => {
    const grouped = new Map<string, CoverCandidateRow[]>();
    for (const candidate of liveCandidates) grouped.set(candidate.editionId, [...(grouped.get(candidate.editionId) ?? []), candidate]);
    return grouped;
  }, [liveCandidates]);

  const seriesOptions = useMemo(() => [...new Set(rows.map((row) => row.series).filter((value): value is string => Boolean(value)))].sort(), [rows]);
  const languageOptions = useMemo(() => [...new Set(rows.map((row) => row.language).filter((value): value is string => Boolean(value)))].sort(), [rows]);
  const publisherOptions = useMemo(() => [...new Set(rows.map((row) => publisherDisplayName(row.publisher)))].sort(), [rows]);

  const filteredRows = useMemo(() => rows
    .filter((row) => row.editionId !== focusedRow?.editionId)
    .filter((row) => {
      if (series !== "all" && row.series !== series) return false;
      if (language !== "all" && row.language !== language) return false;
      if (publisher !== "all" && publisherDisplayName(row.publisher) !== publisher) return false;
      if (status !== "all" && row.coverStatus !== status) return false;
      if (onlyWithSales && row.verifiedSaleCount === 0) return false;
      if (onlyWithCandidates && !(candidatesByEdition.get(row.editionId)?.length)) return false;
      return true;
    }), [rows, focusedRow, series, language, publisher, status, onlyWithSales, onlyWithCandidates, candidatesByEdition]);

  return (
    <>
      <CandidateFinder />
      <section className="cover-review-operator">
        <label>Reviewer name or initials<input onChange={(event) => setReviewer(event.target.value)} placeholder="Type once for this session" value={reviewer} /></label>
        <p>Typed once and used for every decision below. A note is optional — every decision is stamped with this name and a timestamp regardless.</p>
      </section>
      <CandidateBulkPanel
        candidates={liveCandidates}
        editionsById={editionsById}
        onDecided={(ids) => setDecidedIds((current) => new Set([...current, ...ids]))}
        reviewer={reviewer}
      />
      {upgrade ? <CoverUpgradeSection upgrade={upgrade} reviewer={reviewer} /> : null}
      {focusedRow ? (
        <section className="review-list-section cover-review-focused-section">
          <div className="section-intro"><p className="eyebrow">Reviewing one edition</p><h2>{focusedRow.title ?? "Untitled edition"}</h2></div>
          <div className="review-list">
            <CoverQueueRowCard candidates={candidatesByEdition.get(focusedRow.editionId) ?? []} edition={focusedRow} reviewer={reviewer} onReviewerChange={setReviewer} focused />
          </div>
        </section>
      ) : null}

      <section className="review-list-section coverage-filters-section">
        <div className="section-intro"><p className="eyebrow">Narrow the queue</p><h2>Filters</h2></div>
        <div className="browse-controls coverage-filters" aria-label="Filter the cover review queue">
          <label>Series<select value={series} onChange={(event) => setSeries(event.target.value)}><option value="all">All series</option>{seriesOptions.map((value) => <option key={value} value={value}>{value}</option>)}</select></label>
          <label>Language<select value={language} onChange={(event) => setLanguage(event.target.value)}><option value="all">All languages</option>{languageOptions.map((value) => <option key={value} value={value}>{value}</option>)}</select></label>
          <label>Publisher<select value={publisher} onChange={(event) => setPublisher(event.target.value)}><option value="all">All publishers</option>{publisherOptions.map((value) => <option key={value} value={value}>{value}</option>)}</select></label>
          <label>Cover status<select value={status} onChange={(event) => setStatus(event.target.value)}><option value="all">Any</option><option value="missing">Missing</option><option value="candidate">Under review</option><option value="rejected">Not confirmed</option></select></label>
        </div>
        <label className="cover-review-sales-filter"><input checked={onlyWithSales} onChange={(event) => setOnlyWithSales(event.target.checked)} type="checkbox" /> Has verified sales</label>
        <label className="cover-review-sales-filter"><input checked={onlyWithCandidates} onChange={(event) => setOnlyWithCandidates(event.target.checked)} type="checkbox" /> Has discovered candidates</label>
        <p className="coverage-filter-count"><strong>{filteredRows.length}</strong> of {rows.length} editions match these filters.</p>
      </section>

      <section className="review-list-section">
        <div className="section-intro"><p className="eyebrow">Priority queue</p><h2>Editions without a verified cover</h2><p className="section-copy">Sorted by verified-sale count — editions already earning sales are the highest-value cover gaps to close first, since a verified cover is what lets a strong record appear on the homepage shelf.</p></div>
        {filteredRows.length ? (
          <div className="review-list">
            {filteredRows.map((edition) => <CoverQueueRowCard candidates={candidatesByEdition.get(edition.editionId) ?? []} edition={edition} key={edition.editionId} reviewer={reviewer} onReviewerChange={setReviewer} />)}
          </div>
        ) : (
          <div className="review-empty"><strong>No matching editions.</strong><p>Every edition matching these filters already has a verified cover, or the filters are too narrow.</p></div>
        )}
      </section>
    </>
  );
}
