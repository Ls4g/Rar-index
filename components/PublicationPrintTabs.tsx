"use client";

import { useState } from "react";
import Link from "next/link";
import { comparisonGroup, coverVariant, formatPrice, type FxRate } from "@/lib/fx";
import { printLabel } from "@/lib/printClassification";
import { publicListingUrl } from "@/lib/liveListings";
import MarketValuePanel from "@/components/MarketValuePanel";
import PriceHistoryChart from "@/components/PriceHistoryChart";

export type PublicationSale = {
  id: string;
  source_id: string | null;
  source_listing_url: string | null;
  listing_title: string | null;
  sold_date: string | null;
  sale_price: number;
  currency: string;
  grading_company: string | null;
  grade_label: string | null;
  grading_reviewed_at?: string | null;
  match_status: "verified_match" | "needs_review";
  print_classification: "first_print_proven" | "known_later_print" | "printing_not_identified";
  printing_proof_url: string | null;
  known_printing_number: number | null;
};

type PublicationPrintTabsProps = {
  firstPrintSales: PublicationSale[];
  otherSales: PublicationSale[];
  rates: FxRate[];
  sourceNames: Record<string, string>;
  initialTab: "first" | "other";
  editionId: string;
  series: string | null;
  mode?: "publication_prints" | "exact_issue";
};

function formatDate(value: string | null) {
  if (!value) return "Not recorded";
  const date = new Date(value.includes("T") ? value : `${value}T00:00:00`);
  if (Number.isNaN(date.getTime())) return "Not recorded";
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric" }).format(date);
}

function SaleRow({ sale, sourceNames, showPrintClassification = true }: { sale: PublicationSale; sourceNames: Record<string, string>; showPrintClassification?: boolean }) {
  return (
    <div className="observed-sale">
      <div>
        <span className="sale-source">{sale.source_id ? sourceNames[sale.source_id] ?? "Marketplace sale" : "Marketplace sale"}</span>
        <strong>{formatPrice(sale.sale_price, sale.currency)}</strong>
        <small>{formatDate(sale.sold_date)}{sale.grading_company || sale.grade_label ? ` · ${[sale.grading_company, sale.grade_label].filter(Boolean).join(" ")}` : ""}</small>
      </div>
      <div className="sale-classification">
        {coverVariant(sale.listing_title) ? <span className="print-classification-badge is-cover-variant">{coverVariant(sale.listing_title)} cover</span> : null}
        {sale.match_status === "needs_review" ? <span className="sale-status needs_review">Edition match under review</span> : null}
        {showPrintClassification ? (
          <span className={`print-classification-badge is-${sale.print_classification === "first_print_proven" ? "first-print-proven" : "known-later-print"}`}>
            {printLabel(sale.print_classification)}
          </span>
        ) : <span className="print-classification-badge is-exact-issue">Exact issue match</span>}
      </div>
      <div className="observed-sale-links">
        {sale.source_listing_url ? <a href={publicListingUrl(sale.source_listing_url)} target="_blank" rel="noreferrer">View source ↗</a> : null}
        {sale.print_classification === "first_print_proven" && sale.printing_proof_url ? (
          <a href={sale.printing_proof_url} target="_blank" rel="noreferrer">View printing evidence ↗</a>
        ) : null}
      </div>
    </div>
  );
}

// Splits one classification group into "Verified — counted" / "Under
// review — not counted" the same way the page has always separated sales,
// just repeated per print group instead of once for the whole edition.
function SaleGroupList({ sales, sourceNames, showPrintClassification = true }: { sales: PublicationSale[]; sourceNames: Record<string, string>; showPrintClassification?: boolean }) {
  const verified = sales.filter((sale) => sale.match_status === "verified_match");
  const pending = sales.filter((sale) => sale.match_status === "needs_review");
  const isGraded = (sale: PublicationSale) => comparisonGroup(sale).graded;
  const mixed = verified.some(isGraded) && !verified.every(isGraded);
  // Raw and graded copies are different markets, so their receipts never share a list.
  const receipts = mixed
    ? [{ label: "Raw copies", sales: verified.filter((sale) => !isGraded(sale)) }, { label: "Graded copies", sales: verified.filter(isGraded) }]
    : [{ label: verified.every(isGraded) ? "Graded copies" : "Verified receipts", sales: verified }];
  if (!sales.length) return <p className="status-message">No sales recorded in this group yet.</p>;
  return (
    <>
      {receipts.map((group) => group.sales.length ? (
        <div className="observed-sales-group" key={group.label}>
          <p className="observed-sales-group-label">{group.label} ({group.sales.length})</p>
          <div className="observed-sales-list">{group.sales.map((sale) => <SaleRow sale={sale} sourceNames={sourceNames} showPrintClassification={showPrintClassification} key={sale.id} />)}</div>
        </div>
      ) : null)}
      {pending.length ? (
        <div className="observed-sales-group">
          <p className="observed-sales-group-label">Under review ({pending.length})</p>
          <div className="observed-sales-list">{pending.map((sale) => <SaleRow sale={sale} sourceNames={sourceNames} showPrintClassification={showPrintClassification} key={sale.id} />)}</div>
        </div>
      ) : null}
    </>
  );
}

// With no completed sales at all, the tab machinery said nothing useful:
// two groups reading 0, an empty one highlighted, and three headings
// explaining how evidence RAR does not have would have been separated. A
// reader who arrives here should be told plainly that there is nothing yet,
// and offered the routes that actually exist for changing that.
function NoSalesYet({ editionId, series, exactIssue = false }: { editionId: string; series: string | null; exactIssue?: boolean }) {
  return (
    <div className="publication-no-sales">
      <strong>No completed sale verified yet</strong>
      <p>
        RAR only records a sale once it has a working link to the completed listing and can tie it to this exact
        {exactIssue ? "magazine issue" : "publication"}. Nothing has cleared that bar here, so there is no price to show — rather than an estimate.
      </p>
      <div className="publication-no-sales-actions">
        <Link className="is-primary" href={`/portfolio?edition=${editionId}`}>Add to your portfolio</Link>
        <Link href={`/request-edition?edition=${editionId}`}>Ask RAR to research this</Link>
        {series ? <Link href={`/browse?q=${encodeURIComponent(series)}`}>See the rest of {series}</Link> : <Link href="/browse">Browse the catalogue</Link>}
      </div>
      <small>Seen this sell somewhere? Send the original listing using the report form further down — it goes to a human reviewer, never straight onto the page.</small>
    </div>
  );
}

export default function PublicationPrintTabs({ firstPrintSales, otherSales, rates, sourceNames, initialTab, editionId, series, mode = "publication_prints" }: PublicationPrintTabsProps) {
  const [tab, setTab] = useState<"first" | "other">(initialTab);
  const exactIssueSales = [...firstPrintSales, ...otherSales];
  const foilSales = exactIssueSales.filter((sale) => coverVariant(sale.listing_title)).length;

  if (!exactIssueSales.length) return <NoSalesYet editionId={editionId} series={series} exactIssue={mode === "exact_issue"} />;

  if (mode === "exact_issue") {
    const verified = exactIssueSales.filter((sale) => sale.match_status === "verified_match");
    return (
      <div className="publication-print-tabs exact-issue-sales">
        <div className="print-tab-panel">
          <div className="print-tab-valuation">
            <p className="eyebrow">RAR market evidence · Exact issue</p>
            <MarketValuePanel sales={verified} rates={rates} />
          </div>
          <PriceHistoryChart rates={rates} sales={verified} />
          <h2 className="market-receipts-heading">Verified sales and original receipts</h2>
      <p className="identify-link-note">Is yours a first print? <Link href="/identify">How to check the copyright page ↗</Link></p>
          <SaleGroupList sales={exactIssueSales} sourceNames={sourceNames} showPrintClassification={false} />
        </div>
      </div>
    );
  }

  const firstVerified = firstPrintSales.filter((sale) => sale.match_status === "verified_match");
  const laterVerified = otherSales.filter((sale) => sale.match_status === "verified_match");

  // One chart for the whole publication. Every verified sale goes in as a
  // point; only groups with enough comparable sales receive a line.
  const allVerified = [...firstPrintSales, ...otherSales].filter((sale) => sale.match_status === "verified_match");

  return (
    <div className="publication-print-tabs">
      <PriceHistoryChart rates={rates} sales={allVerified} />

      <h2 className="market-receipts-heading">Verified sales and original receipts</h2>

      {foilSales ? <p className="print-tab-hint gold-foil-note"><strong>Also sold with a gold-foil cover.</strong> It has the same ISBN but its own market, so its {foilSales} {foilSales === 1 ? "sale is" : "sales are"} labelled below and priced separately.</p> : null}

      <div className="print-tab-bar" role="tablist" aria-label="Print groups">
        <button type="button" role="tab" aria-selected={tab === "first"} className={tab === "first" ? "is-active" : ""} onClick={() => setTab("first")}>
          First prints <span>{firstPrintSales.length}</span>
        </button>
        <button type="button" role="tab" aria-selected={tab === "other"} className={tab === "other" ? "is-active" : ""} onClick={() => setTab("other")}>
          Later printings <span>{otherSales.length}</span>
        </button>
      </div>

      {tab === "first" ? (
        <div className="print-tab-panel" role="tabpanel">
          <div className="print-tab-valuation">
            <p className="eyebrow">RAR market evidence · First print</p>
            <MarketValuePanel sales={firstVerified} rates={rates} />
          </div>
          <SaleGroupList sales={firstPrintSales} sourceNames={sourceNames} />
        </div>
      ) : (
        <div className="print-tab-panel" role="tabpanel">
          <div className="print-tab-valuation">
            <p className="eyebrow">RAR market evidence · Later printing</p>
            <MarketValuePanel sales={laterVerified} rates={rates} />
          </div>
          <p className="print-tab-hint">Any copy not proven to be a first print. Open a sale to check its exact printing.</p>
          <SaleGroupList sales={otherSales} sourceNames={sourceNames} />
        </div>
      )}
    </div>
  );
}
