"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { detectGradingEvidence, parseSubmittedSaleLinks } from "@/lib/submittedSale";
import { useStaffReviewer } from "@/lib/useStaffReviewer";

type Edition = {
  id: string;
  title: string | null;
  series: string | null;
  volume_number: string | number | null;
  language: string | null;
  isbn_13: string | null;
  publisher: string | null;
  format: string | null;
  release_date: string | null;
};
type Source = { id: string; name: string | null };
type PrintClassification = "printing_not_identified" | "known_later_print" | "first_print_proven";
type SaleType = "unknown" | "auction" | "fixed_price" | "best_offer";
type EbayEvidence = {
  itemId: string;
  state: string;
  title: string;
  soldPrice: number | null;
  soldCurrency: string | null;
  soldAt: string | null;
  shippingPrice: number | null;
  quantitySold: number | null;
  buyingFormat: string | null;
  bestOffer: boolean;
  imageUrls: string[];
  itemSpecifics: Array<{ name: string; values: string[] }>;
  detail: string;
};
type LookupResult = { listingUrl: string; itemId?: string; evidence?: EbayEvidence; error?: string };
type BatchRow = {
  key: string;
  listingUrl: string;
  externalId: string;
  listingTitle: string;
  soldDate: string;
  salePrice: string;
  shippingPrice: string;
  currency: string;
  quantity: string;
  saleType: SaleType;
  isGraded: boolean;
  gradingCompany: string;
  gradeLabel: string;
  printClassification: PrintClassification;
  printingProofUrl: string;
  knownPrintingNumber: string;
  intakeNotes: string;
  lookupWarning: string;
  lookupState: string;
  gradingConflict: boolean;
  initialMissing: string[];
  status: "draft" | "saving" | "saved" | "failed";
  resultMessage: string;
};

function editionLabel(edition: Edition) {
  return [edition.title, edition.series && !edition.title?.toLocaleLowerCase().includes(edition.series.toLocaleLowerCase()) ? edition.series : null, edition.volume_number ? `Vol. ${edition.volume_number}` : null, edition.language, edition.publisher, edition.format, edition.release_date?.slice(0, 4), edition.isbn_13 ? `ISBN ${edition.isbn_13}` : "ISBN pending"]
    .filter(Boolean).join(" · ");
}

function rowFromLookup(result: LookupResult): BatchRow {
  const evidence = result.evidence;
  const format = (evidence?.buyingFormat ?? "").toUpperCase();
  const grading = detectGradingEvidence(evidence?.title ?? "", evidence?.itemSpecifics ?? []);
  const row: BatchRow = {
    key: evidence?.itemId || result.itemId || result.listingUrl,
    listingUrl: result.listingUrl,
    externalId: evidence?.itemId || result.itemId || "",
    listingTitle: evidence?.title ?? "",
    soldDate: evidence?.soldAt?.slice(0, 10) ?? "",
    salePrice: evidence?.soldPrice === null || evidence?.soldPrice === undefined ? "" : String(evidence.soldPrice),
    shippingPrice: evidence?.shippingPrice === null || evidence?.shippingPrice === undefined ? "" : String(evidence.shippingPrice),
    currency: evidence?.soldCurrency?.toUpperCase() ?? "",
    // GetItem's QuantitySold is a listing-lifetime total, not the quantity
    // purchased in the transaction the reviewer is adding.
    quantity: "1",
    saleType: evidence?.bestOffer ? "best_offer" : format.includes("AUCTION") ? "auction" : format ? "fixed_price" : "unknown",
    isGraded: grading.isGraded,
    gradingCompany: grading.company,
    gradeLabel: grading.grade,
    printClassification: "printing_not_identified",
    printingProofUrl: "",
    knownPrintingNumber: "",
    intakeNotes: "",
    lookupWarning: result.error ?? (evidence?.quantitySold && evidence.quantitySold > 1 ? evidence.detail : ""),
    lookupState: evidence?.state ?? "unknown",
    gradingConflict: grading.conflict,
    initialMissing: [],
    status: "draft",
    resultMessage: "",
  };
  row.initialMissing = missingFacts(row);
  return row;
}

function rowIsReady(row: BatchRow) {
  if (row.lookupState === "active" || row.lookupState === "completed_unsold") return false;
  if (!row.listingUrl || !row.externalId || !row.listingTitle || !row.soldDate || !row.salePrice || !/^[A-Z]{3}$/.test(row.currency)) return false;
  if (row.isGraded && (!row.gradingCompany || !row.gradeLabel)) return false;
  if (row.printClassification === "first_print_proven" && !row.printingProofUrl) return false;
  return row.status !== "saved";
}

function missingFacts(row: BatchRow) {
  const missing: string[] = [];
  if (!row.listingTitle) missing.push("title");
  if (!row.soldDate) missing.push("sold date");
  if (!row.salePrice) missing.push("item price");
  if (!/^[A-Z]{3}$/.test(row.currency)) missing.push("currency");
  if (row.isGraded && !row.gradingCompany) missing.push("grader");
  if (row.isGraded && !row.gradeLabel) missing.push("grade");
  if (row.printClassification === "first_print_proven" && !row.printingProofUrl) missing.push("copyright-page proof link");
  return missing;
}

const MAX_SEND = 240;
const SEND_CHUNK = 20;
const COPY_LINKS_BOOKMARKLET = `javascript:(()=>{const s=new Set();document.querySelectorAll('a[href*="/itm/"]').forEach(a=>{const m=a.href.match(/\\/itm\\/(?:[^/?]+\\/)?(\\d{9,})/);if(m)s.add(location.origin+'/itm/'+m[1])});const t=[...s].join('\\n');const done=()=>alert(s.size+' eBay links copied. Paste them into RAR Add sale.');navigator.clipboard.writeText(t).then(done,()=>prompt('Copy these '+s.size+' links:',t))})()`;

export default function BulkApprovedSalesForm({
  initialEditionId = "",
  editions,
  sources,
}: {
  initialEditionId?: string;
  editions: Edition[];
  sources: Source[];
}) {
  const [query, setQuery] = useState("");
  const [selectedEdition, setSelectedEdition] = useState<Edition | null>(() => editions.find((edition) => edition.id === initialEditionId) ?? null);
  const [sourceId] = useState(() => sources.find((source) => source.name === "eBay Sold")?.id ?? "");
  const [reviewer, setReviewer] = useStaffReviewer();
  const [pastedLinks, setPastedLinks] = useState("");
  const [rows, setRows] = useState<BatchRow[]>([]);
  const [message, setMessage] = useState("");
  const [preparing, setPreparing] = useState(false);
  const [publishing, setPublishing] = useState(false);
  type QueuedLink = { listingUrl: string; title?: string; edition?: string; note: string; status: "queued" | "known" | "skipped" };
  const [queuedLinks, setQueuedLinks] = useState<QueuedLink[]>([]);

  // No edition chosen: RAR identifies each listing and sends it to Fast
  // review as a lead. Nothing is verified here.
  async function sendToFastReview() {
    const listingUrls = parseSubmittedSaleLinks(pastedLinks);
    if (!listingUrls.length) { setMessage("Paste at least one eBay item link."); return; }
    if (listingUrls.length > MAX_SEND) { setMessage(`Use no more than ${MAX_SEND} links at once.`); return; }
    setPreparing(true);
    setMessage("");
    setQueuedLinks([]);
    const all: QueuedLink[] = [];
    try {
      // A whole results page is sent in small requests, so no single one
      // runs long; each reads eBay and queues its links before the next.
      for (let index = 0; index < listingUrls.length; index += SEND_CHUNK) {
        setMessage(`Reading eBay… ${Math.min(index + SEND_CHUNK, listingUrls.length)} of ${listingUrls.length}`);
        const response = await fetch("/api/add-sale", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "queue_links", listingUrls: listingUrls.slice(index, index + SEND_CHUNK) }) });
        const data = await response.json().catch(() => ({})) as { results?: QueuedLink[]; error?: string };
        if (!response.ok || !data.results) throw new Error(`${data.error ?? "The links could not be sent."}${all.length ? ` (${all.filter((result) => result.status === "queued").length} were already sent.)` : ""}`);
        all.push(...data.results);
        setQueuedLinks([...all]);
      }
      const sent = all.filter((result) => result.status === "queued").length;
      setMessage(`${sent} of ${all.length} sent to Fast review.`);
      setPastedLinks(all.filter((result) => result.status === "skipped").map((result) => result.listingUrl).join("\n"));
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "The links could not be sent.");
    } finally {
      setPreparing(false);
    }
  }

  // Bookmark for the eBay results page: copies every listing link on the page
  // the reviewer is looking at. React won't render a javascript: href, so it
  // is set on the element directly.
  const bookmark = useRef<HTMLAnchorElement>(null);
  useEffect(() => { bookmark.current?.setAttribute("href", COPY_LINKS_BOOKMARKLET); }, []);
  const visibleSuggestions = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase();
    if (needle.length < 2 || selectedEdition) return [];
    // Word by word, so "astro boy 4" or "astro boy vol 4" finds "Astro Boy,
    // Vol. 4"; a number must be the volume (or part of the ISBN), and
    // results come in volume order instead of stopping at the first ten.
    const words = needle.replace(/[,.:;()#]/g, " ").split(/\s+/).filter((word) => word && !/^(?:vol|volume|v)$/.test(word));
    const volumeWords = words.filter((word) => /^\d+$/.test(word));
    const textWords = words.filter((word) => !/^\d+$/.test(word));
    return editions.filter((edition) => {
      const haystack = [edition.title, edition.series, edition.publisher, edition.language].filter(Boolean).join(" ").toLocaleLowerCase();
      if (!textWords.every((word) => haystack.includes(word))) return false;
      return volumeWords.every((word) => String(edition.volume_number ?? "").replace(/^0+/, "") === word.replace(/^0+/, "") || (edition.isbn_13 ?? "").includes(word));
    }).sort((a, b) => (Number(a.volume_number) || 0) - (Number(b.volume_number) || 0) || String(a.title).localeCompare(String(b.title))).slice(0, 40);
  }, [editions, query, selectedEdition]);
  const pastedLinkCount = useMemo(() => parseSubmittedSaleLinks(pastedLinks).length, [pastedLinks]);
  const readyCount = useMemo(() => rows.filter(rowIsReady).length, [rows]);
  const savedCount = rows.filter((row) => row.status === "saved").length;

  function updateRow(key: string, values: Partial<BatchRow>) {
    setRows((current) => current.map((row) => row.key === key ? { ...row, ...values, status: row.status === "saved" ? "saved" : "draft", resultMessage: "" } : row));
  }

  function changeEdition() {
    setSelectedEdition(null);
    setPastedLinks("");
    setRows([]);
    setQuery("");
    setMessage("");
  }

  function clearEnteredSales() {
    setPastedLinks("");
    setRows([]);
    setMessage("Form cleared. Sales already published to RAR were not changed.");
  }

  async function prepareBatch() {
    const listingUrls = parseSubmittedSaleLinks(pastedLinks);
    if (!selectedEdition) { setMessage("Choose the exact RAR edition for this batch first."); return; }
    if (!listingUrls.length) { setMessage("Paste at least one eBay item link."); return; }
    if (listingUrls.length > 25) { setMessage("Use no more than 25 unique links in one batch."); return; }
    setPreparing(true);
    setMessage("");
    try {
      const response = await fetch("/api/add-sale", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "lookup_batch", listingUrls }),
      });
      const data = await response.json() as { results?: LookupResult[]; error?: string };
      if (!response.ok || !data.results) throw new Error(data.error ?? "The batch could not be prepared.");
      setRows(data.results.map(rowFromLookup));
      const blocked = data.results.filter((result) => result.evidence?.state === "active" || result.evidence?.state === "completed_unsold").length;
      const manual = data.results.filter((result) => result.error && result.evidence?.state !== "active" && result.evidence?.state !== "completed_unsold").length;
      setMessage(`Prepared ${data.results.length} links.${blocked ? ` ${blocked} still active or unsold and cannot publish.` : ""}${manual ? ` ${manual} need facts from the sold page.` : ""} Check the edition, printing and grading, then publish ready rows together.`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "The batch could not be prepared.");
    } finally {
      setPreparing(false);
    }
  }

  function applyPrintToDraftRows(value: PrintClassification) {
    setRows((current) => current.map((row) => row.status === "saved" ? row : { ...row, printClassification: value }));
  }

  async function publishBatch() {
    if (!selectedEdition || !sourceId || !reviewer.trim()) { setMessage("Choose the edition and enter the reviewer before publishing."); return; }
    const readyRows = rows.filter(rowIsReady);
    if (!readyRows.length) { setMessage("No rows are ready. Complete the highlighted missing fields first."); return; }
    setPublishing(true);
    setMessage("");
    let added = 0;
    let failed = 0;
    for (let index = 0; index < readyRows.length; index += 3) {
      const chunk = readyRows.slice(index, index + 3);
      setRows((current) => current.map((row) => chunk.some((entry) => entry.key === row.key) ? { ...row, status: "saving" } : row));
      const results = await Promise.all(chunk.map(async (row) => {
        try {
          const response = await fetch("/api/add-sale", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              action: "approve", humanConfirmed: true, editionId: selectedEdition.id, sourceId, reviewer,
              submittedText: "", sourceListingUrl: row.listingUrl, externalId: row.externalId,
              listingTitle: row.listingTitle, soldDate: row.soldDate, salePrice: row.salePrice,
              shippingPrice: row.shippingPrice, currency: row.currency, quantity: row.quantity,
              saleType: row.saleType, priceCorroborationUrl: row.saleType === "best_offer" ? row.listingUrl : "",
              isGraded: row.isGraded, gradingCompany: row.gradingCompany, gradeLabel: row.gradeLabel,
              printClassification: row.printClassification, printingProofUrl: row.printingProofUrl,
              knownPrintingNumber: row.knownPrintingNumber, intakeNotes: row.intakeNotes,
            }),
          });
          const data = await response.json() as { error?: string };
          if (!response.ok) throw new Error(data.error ?? "Sale could not be saved.");
          return { key: row.key, status: "saved" as const, message: "Published as verified evidence." };
        } catch (error) {
          return { key: row.key, status: "failed" as const, message: error instanceof Error ? error.message : "Sale could not be saved." };
        }
      }));
      added += results.filter((result) => result.status === "saved").length;
      failed += results.filter((result) => result.status === "failed").length;
      setRows((current) => current.map((row) => {
        const result = results.find((entry) => entry.key === row.key);
        return result ? { ...row, status: result.status, resultMessage: result.message } : row;
      }));
    }
    setPublishing(false);
    setMessage(`${added} sale${added === 1 ? "" : "s"} published${failed ? `; ${failed} need attention` : ""}. Every successful row is already verified—there is no second queue.`);
  }

  return <section className="bulk-approved-sales" id="bulk-approved-sales" aria-labelledby="bulk-approved-sales-heading">
    <div className="bulk-sale-heading">
      <div><p className="eyebrow">Fast lane</p><h2 id="bulk-approved-sales-heading">Bulk approved sales</h2><p>Paste sold links from any series (a whole eBay results page works) and send them to Fast review — RAR works out each edition. Or choose one exact edition first to approve them here in one go.</p></div>
      <div className="bulk-sale-heading-actions">
        {rows.length ? <strong>{savedCount}/{rows.length} published</strong> : null}
        {rows.length || pastedLinks.trim() ? <><button type="button" onClick={clearEnteredSales}>Start a fresh batch</button><small>Clears this form only. Published sales stay saved.</small></> : null}
      </div>
    </div>

    <section className="approved-listing-reviewer">
      <div><strong>Reviewer</strong><small>This is your human approval. It is written to every sale and audit record.</small></div>
      <label>Name / initials<input required value={reviewer} onChange={(event) => setReviewer(event.target.value)} placeholder="SP" /></label>
    </section>

    <div className="bulk-sale-edition">
      <span>1</span><div><strong>Which exact edition do all these links belong to?</strong><small>Optional. Leave it empty to mix series and send them to Fast review.</small>
      {selectedEdition ? <div className="selected-edition"><strong>{editionLabel(selectedEdition)}</strong><button type="button" onClick={changeEdition}>Change edition</button></div> : <>
        <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search title or series" autoComplete="off" />
        {visibleSuggestions.length ? <div className="edition-suggestions">{visibleSuggestions.map((edition) => <button type="button" key={edition.id} onClick={() => setSelectedEdition(edition)}>{editionLabel(edition)}</button>)}</div> : null}
      </>}</div>
    </div>

    <div className="bulk-sale-links">
      <span>2</span><label><strong>Paste eBay sold-listing links</strong><small>Whole results page: drag <a className="bulk-sale-bookmarklet" href="#" onClick={(event) => event.preventDefault()} ref={bookmark}>Copy eBay links</a> to your bookmarks bar, click it on eBay&apos;s sold results, then paste here. One link per line otherwise. For Best Offers, copy the accepted item price now shown on the original eBay sold page.</small><textarea value={pastedLinks} onChange={(event) => setPastedLinks(event.target.value)} rows={6} placeholder={'https://www.ebay.co.uk/itm/123456789012\nhttps://www.ebay.com/itm/987654321098'} /></label>
      {selectedEdition
        ? <button type="button" disabled={preparing || pastedLinkCount === 0} onClick={prepareBatch}>{preparing ? "Reading links…" : pastedLinkCount ? `Prepare ${pastedLinkCount} link${pastedLinkCount === 1 ? "" : "s"}` : "Paste links to begin"}</button>
        : <button type="button" disabled={preparing || pastedLinkCount === 0} onClick={() => void sendToFastReview()}>{preparing ? "Reading eBay…" : pastedLinkCount ? `Send ${pastedLinkCount} to Fast review` : "Paste links to begin"}</button>}
    </div>

    {queuedLinks.length ? (
      <ul className="bulk-sale-queued">
        {queuedLinks.map((link) => (
          <li className={`is-${link.status}`} key={link.listingUrl}>
            <strong>{link.status === "queued" ? "Sent" : link.status === "known" ? "Already in RAR" : "Not sent"}</strong>
            <span>{link.title ?? link.listingUrl}</span>
            <small>{link.edition ? `→ ${link.edition}` : ""}{link.note ? `${link.edition ? " · " : ""}${link.note}` : ""}</small>
          </li>
        ))}
        {queuedLinks.some((link) => link.status === "queued") ? <li className="bulk-sale-queued-go"><a href="/price-coverage?mode=fast">Open Fast review →</a></li> : null}
      </ul>
    ) : null}

    {rows.length ? <>
      <div className="bulk-sale-toolbar"><div><strong>3. Check only what needs attention</strong><span>RAR has filled the available eBay facts.</span></div><label>Apply printing to all unpublished<select defaultValue="" onChange={(event) => { if (event.target.value) applyPrintToDraftRows(event.target.value as PrintClassification); }}><option value="">Choose…</option><option value="printing_not_identified">Printing not identified</option><option value="known_later_print">Known later printing</option><option value="first_print_proven">First print — proven</option></select></label></div>
      <div className="bulk-sale-rows">{rows.map((row, rowIndex) => {
        const ready = rowIsReady(row);
        const blocked = row.lookupState === "active" || row.lookupState === "completed_unsold";
        const missing = missingFacts(row);
        const stateClass = row.status === "saved" ? "saved" : blocked ? "blocked" : row.status === "failed" ? "failed" : ready ? "ready" : "needs-input";
        return <article className={`bulk-sale-row ${stateClass}`} key={row.key}>
          <header><span>{rowIndex + 1}</span><div><strong>{row.listingTitle || "Listing details needed"}</strong><a href={row.listingUrl} target="_blank" rel="noreferrer">Open source ↗</a></div><em>{row.status === "saved" ? "Published" : blocked ? "Cannot publish" : ready ? "Ready" : "Needs input"}</em></header>
          <p className="bulk-sale-facts">{[
            row.salePrice ? `${row.currency} ${row.salePrice}` : "Price needed",
            row.soldDate || "Date needed",
            row.isGraded ? `Graded${row.gradingCompany ? ` · ${row.gradingCompany}` : " · grader needed"}${row.gradeLabel ? ` ${row.gradeLabel}` : " · grade needed"}` : "Raw",
            row.saleType === "best_offer" ? "Best Offer" : null,
          ].filter(Boolean).join(" · ")}</p>
          {row.lookupWarning ? <p className="bulk-sale-warning">eBay lookup: {row.lookupWarning}{blocked ? " This link cannot be published as a completed sale." : " Enter only facts you personally verified on the sold page."}</p> : null}
          {row.gradingConflict ? <p className="bulk-sale-warning">The title and eBay item specifics disagree about the grade or grader. Check the slab and fill the missing field.</p> : null}
          {missing.length && !blocked ? <p className="bulk-sale-missing">Only fill: {missing.join(", ")}.</p> : null}
          <div className="bulk-sale-fields bulk-sale-essential">
            <label>Print<select value={row.printClassification} onChange={(event) => updateRow(row.key, { printClassification: event.target.value as PrintClassification })}><option value="printing_not_identified">Not identified</option><option value="known_later_print">Later print</option><option value="first_print_proven">First print — proven</option></select></label>
            {row.initialMissing.includes("title") ? <label className="wide">Listing title<input value={row.listingTitle} onChange={(event) => updateRow(row.key, { listingTitle: event.target.value })} /></label> : null}
            {row.initialMissing.includes("sold date") ? <label>Sold date<input type="date" value={row.soldDate} onChange={(event) => updateRow(row.key, { soldDate: event.target.value })} /></label> : null}
            {row.initialMissing.includes("item price") ? <label>Item price<input inputMode="decimal" value={row.salePrice} onChange={(event) => updateRow(row.key, { salePrice: event.target.value })} placeholder="Excluding delivery and fees" /></label> : null}
            {row.initialMissing.includes("currency") ? <label>Currency<input maxLength={3} value={row.currency} onChange={(event) => updateRow(row.key, { currency: event.target.value.toUpperCase() })} /></label> : null}
            {row.isGraded && (row.initialMissing.includes("grader") || !row.gradingCompany) ? <label>Grader<input value={row.gradingCompany} onChange={(event) => updateRow(row.key, { gradingCompany: event.target.value.toUpperCase(), gradingConflict: false })} placeholder="BGS, CGC, PSA…" /></label> : null}
            {row.isGraded && (row.initialMissing.includes("grade") || !row.gradeLabel) ? <label>Grade<input value={row.gradeLabel} onChange={(event) => updateRow(row.key, { gradeLabel: event.target.value, gradingConflict: false })} placeholder="e.g. 9.2" /></label> : null}
            {row.printClassification === "first_print_proven" ? <label className="wide attention">Copyright-page proof link<input type="url" value={row.printingProofUrl} onChange={(event) => updateRow(row.key, { printingProofUrl: event.target.value })} placeholder="Required for this sold copy" /></label> : null}
          </div>
          <details><summary>Edit imported details or add a note</summary><div className="bulk-sale-fields">
            <label className="wide">Listing title<input value={row.listingTitle} onChange={(event) => updateRow(row.key, { listingTitle: event.target.value })} /></label>
            <label>Sold date<input type="date" value={row.soldDate} onChange={(event) => updateRow(row.key, { soldDate: event.target.value })} /></label>
            <label>Item price<input inputMode="decimal" value={row.salePrice} onChange={(event) => updateRow(row.key, { salePrice: event.target.value })} /></label>
            <label>Currency<input maxLength={3} value={row.currency} onChange={(event) => updateRow(row.key, { currency: event.target.value.toUpperCase() })} /></label>
            <label>Sale type<select value={row.saleType} onChange={(event) => updateRow(row.key, { saleType: event.target.value as SaleType })}><option value="unknown">Unknown</option><option value="auction">Auction</option><option value="fixed_price">Fixed price</option><option value="best_offer">Best Offer</option></select></label>
            <label>Copy type<select value={row.isGraded ? "graded" : "raw"} onChange={(event) => updateRow(row.key, { isGraded: event.target.value === "graded" })}><option value="raw">Raw</option><option value="graded">Graded</option></select></label>
            {row.isGraded ? <><label>Grader<input value={row.gradingCompany} onChange={(event) => updateRow(row.key, { gradingCompany: event.target.value.toUpperCase(), gradingConflict: false })} /></label><label>Grade<input value={row.gradeLabel} onChange={(event) => updateRow(row.key, { gradeLabel: event.target.value, gradingConflict: false })} /></label></> : null}
            <label>Delivery<input inputMode="decimal" value={row.shippingPrice} onChange={(event) => updateRow(row.key, { shippingPrice: event.target.value })} /></label><label>Quantity<input min={1} type="number" value={row.quantity} onChange={(event) => updateRow(row.key, { quantity: event.target.value })} /></label><label className="wide">Note<textarea rows={2} value={row.intakeNotes} onChange={(event) => updateRow(row.key, { intakeNotes: event.target.value })} /></label>
          </div></details>
          {row.saleType === "best_offer" ? <p className="bulk-sale-price-note">For Best Offer, use the accepted item price on eBay—not the crossed-out asking price, delivery or Buyer Protection fee.</p> : null}
          {row.resultMessage ? <p className="bulk-sale-result">{row.resultMessage}</p> : null}
        </article>;
      })}</div>
      <div className="bulk-sale-publish"><button type="button" disabled={publishing || readyCount === 0} onClick={publishBatch}>{publishing ? "Publishing ready sales…" : `Approve and publish ${readyCount} ready sale${readyCount === 1 ? "" : "s"}`}</button><p>Successful rows go straight to verified evidence with individual duplicate protection and audit records.</p></div>
    </> : null}
    {message ? <p className="quick-sale-message" role="status">{message}</p> : null}
  </section>;
}
