"use client";

import { englishTitle, isJapaneseEdition } from "@/lib/editionDisplay";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import EditionCover from "@/components/EditionCover";
import { editionDescriptor, evidenceStatusLabel, publisherDisplayName } from "@/lib/editionDisplay";
import { browseCardTitle, browseSeriesKey, browseSeriesName, browseVolumeNumber, compareBrowseEditions, isCollectedFormat, secondaryPrintingIds } from "@/lib/browseOrder";
import { trackPublicJourney } from "@/components/PublicJourneyTracker";
import QuickAddToShelf from "@/components/QuickAddToShelf";
import { canBeGoldFoil } from "@/lib/goldFoil";
import { parseEditionSearch } from "@/lib/editionSearchQuery";

export type BrowseEdition = {
  id: string;
  title: string | null;
  series: string | null;
  volume_number: string | null;
  publisher: string | null;
  language: string | null;
  isbn_13: string | null;
  edition_statement: string | null;
  format: string | null;
  release_date: string | null;
  collectible_type: string | null;
  issue_year: number | null;
  issue_number_label: string | null;
  cumulative_issue_no: number | null;
  madb_id: string | null;
  cover_image_url: string | null;
  cover_verification_status: string | null;
  created_at: string | null;
  verified_sale_count: number;
  firstPrintProvenCount: number;
  printingNotIdentifiedCount: number;
  hasFirstPrintEvidence: boolean;
};

type SortMode = "newest" | "title" | "completeness";

function searchWords(value: string) {
  return value.toLocaleLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

// What "well documented" means for sort/filter purposes: a confirmed cover,
// a proven sale, and proven first-print evidence — not just how many
// optional fields happen to be filled in.
function completenessScore(edition: BrowseEdition) {
  return Number(edition.cover_verification_status === "verified") + Number(edition.verified_sale_count > 0) + Number(Boolean(edition.edition_statement)) + Number(edition.hasFirstPrintEvidence);
}

export default function BrowseEditions({ editions }: { editions: BrowseEdition[] }) {
  const searchParams = useSearchParams();
  const bestDocumented = searchParams.get("collection") === "best-documented";
  const [query, setQuery] = useState(searchParams.get("q") ?? "");
  const initialQuery = useRef(query);
  useEffect(() => {
    if (query.trim().length < 2 || query === initialQuery.current) return;
    const timer = window.setTimeout(() => trackPublicJourney("catalogue_search"), 900);
    return () => window.clearTimeout(timer);
  }, [query]);
  const [language, setLanguage] = useState("all");
  const [publisher, setPublisher] = useState("all");
  const [collectibleType, setCollectibleType] = useState("all");
  const [firstPrintOnly, setFirstPrintOnly] = useState(searchParams.get("printing") === "first");
  const [coverOnly, setCoverOnly] = useState(bestDocumented);
  const [verifiedSalesOnly, setVerifiedSalesOnly] = useState(bestDocumented || searchParams.get("evidence") === "verified-sales");
  const [japaneseOnly, setJapaneseOnly] = useState(false);
  const [sort, setSort] = useState<SortMode>(bestDocumented ? "completeness" : "newest");

  const languages = useMemo(() => [...new Set(editions.map((edition) => edition.language).filter((value): value is string => Boolean(value)))].sort(), [editions]);
  const publishers = useMemo(() => [...new Set(editions.map((edition) => publisherDisplayName(edition.publisher)).filter((value): value is string => Boolean(value)))].sort(), [editions]);
  const collectibleTypes = useMemo(() => [...new Set(editions.map((edition) => edition.collectible_type).filter((value): value is string => Boolean(value)))].sort(), [editions]);

  // One edition per series and language on the shelves (see secondaryPrintingIds).
  const hiddenPrintings = useMemo(() => secondaryPrintingIds(editions, publisherDisplayName), [editions]);
  // Searching "gold foil" makes each + add the foil copy, so a whole foil run
  // can be added from one list.
  const goldFoilSearch = Boolean(parseEditionSearch(query).goldFoil);
  const filtered = useMemo(() => {
    const terms = searchWords(query).split(/\s+/).filter(Boolean);
    const isbnQuery = query.replace(/[^0-9Xx]/g, "");
    return editions.filter((edition) => {
      // Other printings stay off the shelves unless someone searches their exact ISBN.
      if (hiddenPrintings.has(edition.id) && !(isbnQuery.length >= 10 && edition.isbn_13?.slice(3, 12) === isbnQuery.slice(-10, -1))) return false;
      const searchable = searchWords([edition.title, edition.series, edition.volume_number ? `Vol. ${edition.volume_number}` : null, edition.issue_year, edition.issue_number_label, edition.cumulative_issue_no, edition.madb_id, edition.publisher, publisherDisplayName(edition.publisher), edition.language, edition.isbn_13, editionDescriptor(edition), canBeGoldFoil(edition) ? "gold foil" : null].filter(Boolean).join(" "));
      const searchableWords = searchable.split(" ");
      return terms.every((term) => /^\d$/.test(term) ? searchableWords.includes(term) : searchable.includes(term))
        && (language === "all" || edition.language === language)
        && (publisher === "all" || publisherDisplayName(edition.publisher) === publisher)
        && (collectibleType === "all" || edition.collectible_type === collectibleType)
        && (!firstPrintOnly || edition.hasFirstPrintEvidence)
        && (!coverOnly || edition.cover_verification_status === "verified")
        && (!verifiedSalesOnly || edition.verified_sale_count > 0)
        && (!japaneseOnly || edition.language === "Japanese");
    });
  }, [collectibleType, coverOnly, editions, firstPrintOnly, hiddenPrintings, japaneseOnly, language, publisher, query, verifiedSalesOnly]);

  const groups = useMemo(() => {
    const bySeries = new Map<string, { series: string; editions: BrowseEdition[] }>();
    for (const edition of filtered) {
      const key = browseSeriesKey(edition) || "uncategorised";
      const group = bySeries.get(key) ?? { series: browseSeriesName(edition), editions: [] };
      group.editions.push(edition);
      bySeries.set(key, group);
    }

    const groupList = [...bySeries.values()].map(({ series, editions: list }) => {
      const ordered = [...list].sort(compareBrowseEditions);
      // One shelf per line -- language, singles vs collected, publisher -- so
      // VIZ's singles run 1, 2, 3... unbroken, and the UK Gollancz copies,
      // library rebinds, omnibuses and Japanese originals each sit together.
      const byLine = new Map<string, { label: string; language: string; collected: boolean; publisher: string; editions: BrowseEdition[] }>();
      for (const edition of ordered) {
        const collected = edition.collectible_type !== "zasshi" && isCollectedFormat(edition);
        const publisherName = publisherDisplayName(edition.publisher) ?? "Publisher unknown";
        const languageName = edition.language ?? "Language unknown";
        const key = `${languageName}\u0000${collected ? 1 : 0}\u0000${publisherName}`;
        const line = byLine.get(key) ?? {
          label: [languageName, collected ? "Omnibus & collected" : null, publisherName].filter(Boolean).join(" · "),
          language: languageName, collected, publisher: publisherName, editions: [],
        };
        line.editions.push(edition);
        byLine.set(key, line);
      }
      const lines = [...byLine.values()].sort((left, right) =>
        left.language.localeCompare(right.language)
        || Number(left.collected) - Number(right.collected)
        || right.editions.length - left.editions.length
        || left.publisher.localeCompare(right.publisher));
      const bestCompleteness = Math.max(...list.map(completenessScore));
      const latestCreatedAt = list.reduce((latest, edition) => (edition.created_at && edition.created_at > latest ? edition.created_at : latest), "");
      const verifiedCount = list.filter((edition) => edition.verified_sale_count > 0).length;
      return { series, editions: ordered, lines, bestCompleteness, latestCreatedAt, verifiedCount, total: list.length };
    });

    groupList.sort((left, right) => {
      if (sort === "title") return left.series.localeCompare(right.series);
      if (sort === "completeness") return right.bestCompleteness - left.bestCompleteness || left.series.localeCompare(right.series);
      return right.latestCreatedAt.localeCompare(left.latestCreatedAt);
    });

    return groupList;
  }, [filtered, sort]);

  const resultCount = filtered.length;

  return <>
    {bestDocumented ? (
      <div className="browse-collection-banner">
        <strong>Best-documented editions</strong>
        <p>Filtered to records with a verified sale and a verified cover. Remove a filter below to see the wider catalogue.</p>
      </div>
    ) : null}
    <div className="browse-search-row">
      <label className="browse-search-field">
        <span className="sr-only">Search</span>
        <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search title, issue, series or ISBN" />
      </label>
      <div className="browse-chip-row" role="group" aria-label="Quick filters">
        <button type="button" className={`browse-chip${verifiedSalesOnly ? " is-active" : ""}`} aria-pressed={verifiedSalesOnly} onClick={() => setVerifiedSalesOnly((value) => !value)}>Verified prices</button>
        <button type="button" className={`browse-chip${firstPrintOnly ? " is-active" : ""}`} aria-pressed={firstPrintOnly} onClick={() => setFirstPrintOnly((value) => !value)}>First-print evidence</button>
        <button type="button" className={`browse-chip${japaneseOnly ? " is-active" : ""}`} aria-pressed={japaneseOnly} onClick={() => setJapaneseOnly((value) => !value)}>Japanese originals</button>
        <button type="button" className={`browse-chip${coverOnly ? " is-active" : ""}`} aria-pressed={coverOnly} onClick={() => setCoverOnly((value) => !value)}>Covers sourced</button>
      </div>
    </div>
    <details className="browse-controls">
      <summary>Language, publisher, type &amp; sort</summary>
      <div className="browse-controls-grid">
        <label>Language<select value={language} onChange={(event) => setLanguage(event.target.value)}><option value="all">All languages</option>{languages.map((value) => <option key={value} value={value}>{value}</option>)}</select></label>
        <label>Publisher<select value={publisher} onChange={(event) => setPublisher(event.target.value)}><option value="all">All publishers</option>{publishers.map((value) => <option key={value} value={value}>{value}</option>)}</select></label>
        <label>Type<select value={collectibleType} onChange={(event) => setCollectibleType(event.target.value)}><option value="all">All types</option>{collectibleTypes.map((value) => <option key={value} value={value}>{value === "zasshi" ? "Magazine issues" : value.replaceAll("_", " ")}</option>)}</select></label>
        <label>Sort<select value={sort} onChange={(event) => setSort(event.target.value as SortMode)}><option value="newest">Newest added</option><option value="title">Title A–Z</option><option value="completeness">Most documented</option></select></label>
      </div>
    </details>
    <div className="browse-result-count"><strong>{resultCount}</strong> publication{resultCount === 1 ? "" : "s"} across <strong>{groups.length}</strong> series</div>
    {goldFoilSearch && groups.length ? <p className="browse-foil-note">Gold foil shares its ISBN with the plain cover, so the pictures show the plain one. Each + here adds the gold-foil copy.</p> : null}
    {groups.length ? (
      <div className="browse-series-list">
        {groups.map((group) => (
          <section className="browse-series-group" key={group.series} aria-label={group.series}>
            <div className="browse-series-header">
              <h2>{group.series}</h2>
              <span>{group.total} edition{group.total === 1 ? "" : "s"}{group.verifiedCount ? ` · ${group.verifiedCount} with verified sales` : ""}</span>
            </div>
            {group.lines.map((line) => (
            <div className="browse-line" key={line.label}>
            {group.lines.length > 1 ? <h3 className="browse-line-heading">{line.label} <span>{line.editions.length} edition{line.editions.length === 1 ? "" : "s"}</span></h3> : null}
            <div className="browse-grid">
              {line.editions.map((edition) => {
                const hasVerifiedCover = edition.cover_verification_status === "verified";
                const wellDocumented = hasVerifiedCover && edition.verified_sale_count > 0;
                const isMagazine = edition.collectible_type === "zasshi";
                const displaySeries = browseSeriesName(edition);
                const displayVolume = browseVolumeNumber(edition);
                const issue = isMagazine
                  ? [edition.issue_year, edition.issue_number_label ? `Issue ${edition.issue_number_label}` : null].filter(Boolean).join(" · ")
                  : null;
                const identifier = isMagazine
                  ? edition.cumulative_issue_no ? `Cumulative issue ${edition.cumulative_issue_no}` : edition.madb_id ? `MADB ${edition.madb_id}` : "Issue identity verified"
                  : edition.isbn_13 || "ISBN pending";
                const descriptor = editionDescriptor(edition);
                const editionDetail = descriptor === "Publication record" ? edition.format : descriptor;
                const publisherAndYear = [publisherDisplayName(edition.publisher), edition.release_date?.slice(0, 4)].filter(Boolean).join(" · ");
                return (
                  <div className="browse-card-wrap" key={edition.id}>
                  <Link href={`/edition/${edition.id}`} className={`browse-card${wellDocumented ? " is-well-documented" : ""}`}>
                    <EditionCover title={edition.title} series={displaySeries} volumeNumber={displayVolume} descriptor={isMagazine ? issue : null} language={edition.language} imageUrl={edition.cover_image_url} imageStatus={edition.cover_verification_status} className="browse-card-cover" />
                    <div className="browse-card-body">
                      <p>{[isMagazine ? "Magazine issue" : edition.collectible_type?.replaceAll("_", " "), isMagazine ? issue : displaySeries, !isMagazine && displayVolume ? `Vol. ${displayVolume}` : null, edition.language].filter(Boolean).join(" · ")}</p>
                      <h2>{(isMagazine ? edition.series : browseCardTitle({ ...edition, title: englishTitle(edition) })) || "Untitled publication"}{!isMagazine && isJapaneseEdition(edition) ? <span className="edition-jp-tag">JP</span> : null}</h2>
                      {!isMagazine ? <strong className="browse-card-identity">{publisherAndYear}</strong> : null}
                      {isMagazine ? <strong>{issue || "Magazine issue"}</strong> : editionDetail ? <span className="browse-card-detail">{editionDetail}</span> : null}
                      {!isMagazine && edition.hasFirstPrintEvidence ? (
                        <em className="browse-card-print-badge is-proven">{edition.firstPrintProvenCount} proven first-print sale{edition.firstPrintProvenCount === 1 ? "" : "s"}</em>
                      ) : !isMagazine && edition.printingNotIdentifiedCount > 0 ? (
                        <em className="browse-card-print-badge is-unidentified">{edition.printingNotIdentifiedCount} sale{edition.printingNotIdentifiedCount === 1 ? "" : "s"} with printing not identified</em>
                      ) : null}
                      {isMagazine ? <span>{publisherDisplayName(edition.publisher)}</span> : null}
                      <span className={`browse-card-evidence${wellDocumented ? " is-well-documented" : ""}`}>{evidenceStatusLabel(hasVerifiedCover, edition.verified_sale_count)}</span>
                      <small>{identifier}</small>
                    </div>
                  </Link>
                  {!isMagazine ? <QuickAddToShelf editionId={edition.id} title={(browseCardTitle({ ...edition, title: englishTitle(edition) })) || "this edition"} goldFoil={goldFoilSearch && canBeGoldFoil(edition)} /> : null}
                  </div>
                );
              })}
            </div>
            </div>
            ))}
          </section>
        ))}
      </div>
    ) : <p className="status-message">No publications match those filters. Try removing a filter or searching by ISBN.</p>}
  </>;
}
