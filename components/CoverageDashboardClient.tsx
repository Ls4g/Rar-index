"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { editionDescriptor, publisherDisplayName } from "@/lib/editionDisplay";
import { isPrioritySeries } from "@/lib/prioritySeries";
import { coveragePriorityRank, coverageStrength, isCoveragePrioritySeries, STRONG_COVERAGE_SALE_TARGET } from "@/lib/coveragePriority";

export type CoverageRow = {
  editionId: string;
  title: string | null;
  series: string | null;
  volumeNumber: string | null;
  language: string | null;
  isbn13: string | null;
  publisher: string | null;
  printingNumber: number | null;
  editionStatement: string | null;
  variantName: string | null;
  collectibleType: string | null;
  coverStatus: "missing" | "candidate" | "verified" | "rejected";
  printingOfEditionId: string | null;
  verifiedSaleCount: number;
  reviewSaleCount: number;
  comparableSaleCount: number;
  rawSaleCount: number;
  profileId: string | null;
  pendingLeadCount: number;
};

type SaleRange = "all" | "zero" | "one_two" | "three_plus";
type ProfileFilter = "all" | "has" | "missing";
type QueueKey = "vol1" | "missing-sales" | "weak-sales" | "covers" | "one-gap" | "review";

function isTargetSprintRow(row: CoverageRow) {
  if (row.volumeNumber !== "1") return false;
  return isCoveragePrioritySeries(row.series) || isPrioritySeries(row.series);
}

const coverLabels: Record<CoverageRow["coverStatus"], string> = {
  missing: "Cover pending",
  candidate: "Cover under review",
  rejected: "Cover not confirmed",
  verified: "Verified cover",
};

function coverToneClass(status: CoverageRow["coverStatus"]) {
  if (status === "verified") return "coverage-good";
  if (status === "candidate") return "coverage-neutral";
  return "coverage-warning";
}

function primaryAction(row: CoverageRow) {
  if (row.pendingLeadCount > 0) {
    return { href: "/scout", label: `Review ${row.pendingLeadCount} Scout lead${row.pendingLeadCount === 1 ? "" : "s"}`, tone: "coverage-urgent" };
  }
  if (row.reviewSaleCount > 0) {
    return { href: "/review", label: `Review ${row.reviewSaleCount} pending sale${row.reviewSaleCount === 1 ? "" : "s"}`, tone: "coverage-urgent" };
  }
  if (row.verifiedSaleCount === 0) {
    return row.profileId
      ? { href: `/collection-profiles/${row.profileId}`, label: "Check for sales", tone: "coverage-warning" }
      : { href: `/collection-profiles/new?editionId=${row.editionId}`, label: "Create collection profile", tone: "coverage-warning" };
  }
  if (row.coverStatus !== "verified") return { href: `/cover-review?edition=${row.editionId}`, label: "Source a cover", tone: "coverage-warning" };
  if (row.comparableSaleCount < 3) return { href: `/price-import?editionId=${row.editionId}`, label: "Add sale evidence", tone: "coverage-neutral" };
  return { href: `/edition/${row.editionId}`, label: "View edition", tone: "coverage-good" };
}

function RowActions({ row }: { row: CoverageRow }) {
  // Folded away: up to six links stacked in every row made each one ~165px
  // tall and the page ~98,000px (30 Nov 2026).
  return (
    <details className="coverage-row-links">
      <summary>Links</summary>
      <div className="coverage-row-actions">
      <Link className="staff-action-link" href={`/edition/${row.editionId}`}>Edition -&gt;</Link>
      {row.profileId
        ? <Link className="staff-action-link" href={`/collection-profiles/${row.profileId}`}>Profile -&gt;</Link>
        : <Link className="staff-action-link" href={`/collection-profiles/new?editionId=${row.editionId}`}>New profile -&gt;</Link>}
      {row.pendingLeadCount > 0 ? <Link className="staff-action-link" href="/scout">Scout leads -&gt;</Link> : null}
      {row.reviewSaleCount > 0 ? <Link className="staff-action-link" href="/review">Review sales -&gt;</Link> : null}
      {row.coverStatus === "candidate" || row.coverStatus === "rejected" ? <Link className="staff-action-link" href={`/cover-review?edition=${row.editionId}`}>Cover review -&gt;</Link> : null}
      <Link className="staff-action-link" href={`/price-import?editionId=${row.editionId}`}>Price import -&gt;</Link>
      </div>
    </details>
  );
}

function RowIdentity({ row }: { row: CoverageRow }) {
  return (
    <div className="coverage-row-identity">
      <Link href={`/edition/${row.editionId}`}><strong>{row.title ?? "Untitled edition"}</strong></Link>
      <small>{[row.language, publisherDisplayName(row.publisher), editionDescriptor({ edition_statement: row.editionStatement, printing_number: row.printingNumber, variant_name: row.variantName }), row.printingOfEditionId ? "printing of another record" : null, row.isbn13 ?? "ISBN pending"].filter(Boolean).join(" · ")}</small>
    </div>
  );
}

const PAGE_SIZE = 25;

function CoverageTable({ rows: allRows, emptyMessage }: { rows: CoverageRow[]; emptyMessage: string }) {
  const [limit, setLimit] = useState(PAGE_SIZE);
  if (!allRows.length) return <p className="status-message">{emptyMessage}</p>;
  const rows = allRows.slice(0, limit);
  return (
    <>
    <div className="readiness-table-wrap">
      <table>
        <thead>
          <tr>
            <th>Publication</th>
            <th>Verified sales</th>
            <th>Cover</th>
            <th>Profile</th>
            <th>Coverage</th>
            <th>Next action</th>
            <th>Direct links</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const action = primaryAction(row);
            const strength = coverageStrength({
              coverVerified: row.coverStatus === "verified",
              hasActiveProfile: Boolean(row.profileId),
              comparableSaleCount: row.rawSaleCount,
            });
            return (
              <tr key={row.editionId}>
                <td><RowIdentity row={row} /></td>
                <td>{row.verifiedSaleCount} verified{row.comparableSaleCount !== row.verifiedSaleCount ? ` (${row.comparableSaleCount} comparable)` : ""}{row.reviewSaleCount ? ` · ${row.reviewSaleCount} in review` : ""}</td>
                <td><span className={`coverage-badge ${coverToneClass(row.coverStatus)}`}>{coverLabels[row.coverStatus]}</span></td>
                <td>{row.profileId ? <span className="coverage-badge coverage-good">Active</span> : <span className="coverage-badge coverage-neutral">None</span>}</td>
                <td><span className={`coverage-badge ${strength.strong ? "coverage-good" : "coverage-warning"}`}>{strength.strong ? "Strong" : `${strength.completed}/${strength.total}`}</span>{strength.missing.length ? <small className="coverage-gap-copy">Needs {strength.missing.join(" · ")}</small> : null}</td>
                <td><Link className={`coverage-badge ${action.tone}`} href={action.href}>{action.label}</Link></td>
                <td><RowActions row={row} /></td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
    <p className="coverage-table-more">
      Showing {rows.length} of {allRows.length}
      {allRows.length > rows.length ? <>
        {" · "}<button type="button" onClick={() => setLimit(limit + PAGE_SIZE)}>Show {Math.min(PAGE_SIZE, allRows.length - rows.length)} more</button>
        {" · "}<button type="button" onClick={() => setLimit(allRows.length)}>Show all</button>
      </> : null}
    </p>
    </>
  );
}

export default function CoverageDashboardClient({ rows }: { rows: CoverageRow[] }) {
  const [series, setSeries] = useState("all");
  const [language, setLanguage] = useState("all");
  const [publisher, setPublisher] = useState("all");
  const [coverStatus, setCoverStatus] = useState("all");
  const [saleRange, setSaleRange] = useState<SaleRange>("all");
  const [profileFilter, setProfileFilter] = useState<ProfileFilter>("all");
  const [queue_, setQueue] = useState<QueueKey>("vol1");

  const seriesOptions = useMemo(() => [...new Set(rows.map((row) => row.series).filter((value): value is string => Boolean(value)))].sort(), [rows]);
  const languageOptions = useMemo(() => [...new Set(rows.map((row) => row.language).filter((value): value is string => Boolean(value)))].sort(), [rows]);
  const publisherOptions = useMemo(() => [...new Set(rows.map((row) => publisherDisplayName(row.publisher)))].sort(), [rows]);

  const filteredRows = useMemo(() => rows.filter((row) => {
    if (series !== "all" && row.series !== series) return false;
    if (language !== "all" && row.language !== language) return false;
    if (publisher !== "all" && publisherDisplayName(row.publisher) !== publisher) return false;
    if (coverStatus !== "all" && row.coverStatus !== coverStatus) return false;
    if (saleRange === "zero" && row.verifiedSaleCount !== 0) return false;
    if (saleRange === "one_two" && (row.verifiedSaleCount < 1 || row.verifiedSaleCount > 2)) return false;
    if (saleRange === "three_plus" && row.verifiedSaleCount < 3) return false;
    if (profileFilter === "has" && !row.profileId) return false;
    if (profileFilter === "missing" && row.profileId) return false;
    return true;
  }), [rows, series, language, publisher, coverStatus, saleRange, profileFilter]);

  // High-level counts are deliberately unfiltered — a stable overview of the
  // whole catalogue, independent of whatever the priority lists below are
  // currently narrowed to.
  const counts = useMemo(() => ({
    total: rows.length,
    withVerifiedSale: rows.filter((row) => row.verifiedSaleCount > 0).length,
    chartReady: rows.filter((row) => row.comparableSaleCount >= 3).length,
    withVerifiedCover: rows.filter((row) => row.coverStatus === "verified").length,
    missingBoth: rows.filter((row) => row.verifiedSaleCount === 0 && row.coverStatus !== "verified").length,
    // Every other tile counts publications, so counting them here too made
    // the label "Live Scout leads waiting" read as a lead total and
    // disagree with the Scout inbox by an order of magnitude. Report the
    // real number of leads, and say how many publications they span.
    pendingLeads: rows.reduce((total, row) => total + row.pendingLeadCount, 0),
    withPendingLeads: rows.filter((row) => row.pendingLeadCount > 0).length,
    strongCoverage: rows.filter((row) => coverageStrength({
      coverVerified: row.coverStatus === "verified",
      hasActiveProfile: Boolean(row.profileId),
      comparableSaleCount: row.rawSaleCount,
    }).strong).length,
  }), [rows]);

  const targetSprintRows = useMemo(() => rows
    .filter(isTargetSprintRow)
    .sort((a, b) => {
      const leftRank = coveragePriorityRank(a.series);
      const rightRank = coveragePriorityRank(b.series);
      if (Number.isFinite(leftRank) !== Number.isFinite(rightRank)) return Number.isFinite(leftRank) ? -1 : 1;
      return leftRank - rightRank || (a.language ?? "").localeCompare(b.language ?? "");
    }),
    [rows]);

  const missingSales = useMemo(() => filteredRows
    .filter((row) => row.verifiedSaleCount === 0)
    .sort((a, b) => Number(Boolean(b.profileId)) - Number(Boolean(a.profileId)) || Number(Boolean(b.series)) - Number(Boolean(a.series)) || (a.title ?? "").localeCompare(b.title ?? "")),
    [filteredRows]);

  const weakSales = useMemo(() => filteredRows
    .filter((row) => row.comparableSaleCount === 1 || row.comparableSaleCount === 2)
    .sort((a, b) => b.comparableSaleCount - a.comparableSaleCount || (a.title ?? "").localeCompare(b.title ?? "")),
    [filteredRows]);

  const missingCovers = useMemo(() => filteredRows
    .filter((row) => row.coverStatus !== "verified")
    .sort((a, b) => b.verifiedSaleCount - a.verifiedSaleCount || (a.title ?? "").localeCompare(b.title ?? "")),
    [filteredRows]);

  const highestValue = useMemo(() => filteredRows
    .filter((row) => (row.verifiedSaleCount > 0 && row.coverStatus !== "verified") || (row.coverStatus === "verified" && row.verifiedSaleCount === 0))
    .sort((a, b) => b.verifiedSaleCount - a.verifiedSaleCount),
    [filteredRows]);

  const reviewQueue = useMemo(() => filteredRows
    .filter((row) => row.pendingLeadCount > 0 || row.reviewSaleCount > 0)
    .sort((a, b) => (b.pendingLeadCount + b.reviewSaleCount) - (a.pendingLeadCount + a.reviewSaleCount)),
    [filteredRows]);

  const queues: { key: QueueKey; label: string; rows: CoverageRow[]; copy: string; empty: string }[] = [
    { key: "vol1", label: "Vol. 1 priorities", rows: targetSprintRows.filter((row) => filteredRows.includes(row)),
      copy: `The leading titles from SP's fast-track list, plus RAR's strategic subjects. Strong means a verified cover, an active marketplace profile and ${STRONG_COVERAGE_SALE_TARGET}+ comparable verified raw sales.`,
      empty: "No Volume 1 priority editions match these filters." },
    { key: "missing-sales", label: "No sales", rows: missingSales,
      copy: "Zero verified sales. Editions with a collection profile or a recognised series come first: they are the fastest to act on.",
      empty: "No matching editions are missing sales evidence." },
    { key: "weak-sales", label: "1–2 sales", rows: weakSales,
      copy: "One or two comparable verified sales, closest to chart-ready first.",
      empty: "No matching editions have weak sales evidence." },
    { key: "covers", label: "No verified cover", rows: missingCovers,
      copy: "Cover missing, under review or not confirmed. Editions with the most sales evidence come first.",
      empty: "No matching editions are missing a verified cover." },
    { key: "one-gap", label: "One gap away", rows: highestValue,
      copy: "Verified sales but no cover, or a verified cover but no sales yet.",
      empty: "No matching editions are one gap away from a strong page." },
    { key: "review", label: "Waiting on review", rows: reviewQueue,
      copy: "New Scout leads or pending sale evidence waiting on a staff decision. Nothing here counts as evidence until reviewed.",
      empty: "No matching editions have anything waiting for review." },
  ];
  const active = queues.find((queue) => queue.key === queue_) ?? queues[0];
  const filtersOn = [series, language, publisher, coverStatus, saleRange, profileFilter].some((value) => value !== "all");

  return (
    <>
      <dl className="coverage-stats">
        <div title="Verified, with ISBN, publisher and release date on file."><dt>Publications</dt><dd>{counts.total}</dd></div>
        <div title="At least one completed sale RAR has proven, including a verified print-run record."><dt>With a verified sale</dt><dd>{counts.withVerifiedSale}</dd></div>
        <div title="3+ verified sales in the same raw/graded group."><dt>Chart-ready</dt><dd>{counts.chartReady}</dd></div>
        <div title="Cover art confirmed against a publisher or licensed catalogue record."><dt>Verified cover</dt><dd>{counts.withVerifiedCover}</dd></div>
        <div title={`Verified cover, active search profile and ${STRONG_COVERAGE_SALE_TARGET}+ comparable verified raw sales.`}><dt>Strongly covered</dt><dd>{counts.strongCoverage}</dd></div>
        <div title="No market evidence and no confirmed cover."><dt>No sales and no cover</dt><dd>{counts.missingBoth}</dd></div>
        <div title={`New listing leads not yet reviewed, across ${counts.withPendingLeads} publication${counts.withPendingLeads === 1 ? "" : "s"}.`}><dt>Scout leads waiting</dt><dd>{counts.pendingLeads}</dd></div>
      </dl>

      <div className="browse-controls coverage-filters" aria-label="Filter coverage priorities">
        <label>Series<select value={series} onChange={(event) => setSeries(event.target.value)}><option value="all">All series</option>{seriesOptions.map((value) => <option key={value} value={value}>{value}</option>)}</select></label>
        <label>Language<select value={language} onChange={(event) => setLanguage(event.target.value)}><option value="all">All languages</option>{languageOptions.map((value) => <option key={value} value={value}>{value}</option>)}</select></label>
        <label>Publisher<select value={publisher} onChange={(event) => setPublisher(event.target.value)}><option value="all">All publishers</option>{publisherOptions.map((value) => <option key={value} value={value}>{value}</option>)}</select></label>
        <label>Verified sales<select value={saleRange} onChange={(event) => setSaleRange(event.target.value as SaleRange)}><option value="all">Any</option><option value="zero">Zero</option><option value="one_two">One or two</option><option value="three_plus">Three or more</option></select></label>
        <label>Cover<select value={coverStatus} onChange={(event) => setCoverStatus(event.target.value)}><option value="all">Any</option><option value="missing">Missing</option><option value="candidate">Under review</option><option value="rejected">Not confirmed</option><option value="verified">Verified</option></select></label>
        <label>Profile<select value={profileFilter} onChange={(event) => setProfileFilter(event.target.value as ProfileFilter)}><option value="all">Any</option><option value="has">Has active profile</option><option value="missing">No active profile</option></select></label>
      </div>
      <p className="coverage-filter-count">
        <strong>{filteredRows.length}</strong> of {rows.length} editions match.
        {filtersOn ? <> <button type="button" onClick={() => { setSeries("all"); setLanguage("all"); setPublisher("all"); setCoverStatus("all"); setSaleRange("all"); setProfileFilter("all"); }}>Clear filters</button></> : null}
      </p>

      <div className="coverage-queue-tabs" role="tablist" aria-label="Coverage queues">
        {queues.map((queue) => (
          <button aria-selected={queue.key === active.key} className={queue.key === active.key ? "is-active" : ""} key={queue.key} onClick={() => setQueue(queue.key)} role="tab" type="button">
            {queue.label} <span>{queue.rows.length}</span>
          </button>
        ))}
      </div>
      <section className="review-list-section coverage-queue" role="tabpanel">
        <p className="section-copy">{active.copy}</p>
        <CoverageTable emptyMessage={active.empty} key={active.key} rows={active.rows} />
      </section>
    </>
  );
}
