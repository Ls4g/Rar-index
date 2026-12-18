import Link from "next/link";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";
import CataloguePhotoButton from "@/components/CataloguePhotoButton";
import CoverReviewClient, { type CoverCandidateRow, type CoverQueueRow } from "@/components/CoverReviewClient";
import CoverQualityCheck, { type QualityCover } from "@/components/CoverQualityCheck";
import StaffNav from "@/components/StaffNav";
import { COVER_PROVIDERS_CHANGED_AT } from "@/lib/coverResearchSchedule";
import { isCoverUpgradeDue, UPGRADEABLE_COVER_SOURCES } from "@/lib/coverUpgrade";

export const dynamic = "force-dynamic";

type QueueRow = {
  edition_id: string;
  title: string | null;
  series: string | null;
  volume_number: string | null;
  language: string | null;
  publisher: string | null;
  isbn_13: string | null;
  edition_statement: string | null;
  printing_number: number | null;
  variant_name: string | null;
  collectible_type: string | null;
  cover_image_url: string | null;
  cover_source_url: string | null;
  cover_source_name: string | null;
  cover_verification_status: CoverQueueRow["coverStatus"];
  cover_verified_at: string | null;
  printing_of_edition_id: string | null;
  verified_sale_count: number;
};

type EditionRow = {
  id: string;
  title: string | null;
  series: string | null;
  volume_number: string | null;
  language: string | null;
  publisher: string | null;
  isbn_13: string | null;
  edition_statement: string | null;
  printing_number: number | null;
  variant_name: string | null;
  collectible_type: string | null;
  cover_image_url: string | null;
  cover_source_url: string | null;
  cover_source_name: string | null;
  cover_verification_status: CoverQueueRow["coverStatus"];
  cover_verified_at: string | null;
  printing_of_edition_id: string | null;
};

type CandidateRow = {
  id: string;
  edition_id: string;
  source_name: string;
  cover_image_url: string;
  source_record_url: string;
  candidate_title: string | null;
  candidate_publisher: string | null;
  candidate_language: string | null;
  candidate_isbn_13: string | null;
  match_score: number;
  match_confidence: CoverCandidateRow["matchConfidence"];
  match_reasons: string[] | null;
  discovered_at: string;
};

function mapQueueRow(row: QueueRow): CoverQueueRow {
  return {
    editionId: row.edition_id,
    title: row.title,
    series: row.series,
    volumeNumber: row.volume_number,
    language: row.language,
    publisher: row.publisher,
    isbn13: row.isbn_13,
    editionStatement: row.edition_statement,
    printingNumber: row.printing_number,
    variantName: row.variant_name,
    collectibleType: row.collectible_type,
    coverImageUrl: row.cover_image_url,
    coverSourceUrl: row.cover_source_url,
    coverSourceName: row.cover_source_name,
    coverStatus: row.cover_verification_status ?? "missing",
    coverVerifiedAt: row.cover_verified_at,
    printingOfEditionId: row.printing_of_edition_id,
    verifiedSaleCount: row.verified_sale_count,
  };
}

export default async function CoverReviewPage({
  searchParams,
}: {
  searchParams: Promise<{ edition?: string }>;
}) {
  const { edition: focusedEditionId } = await searchParams;
  const admin = getSupabaseAdmin();

  const [{ data: queueData }, focusedEditionResult, focusedSaleCountResult] = await Promise.all([
    admin
      .from("cover_review_queue")
      .select("edition_id,title,series,volume_number,language,publisher,isbn_13,edition_statement,printing_number,variant_name,collectible_type,cover_image_url,cover_source_url,cover_source_name,cover_verification_status,cover_verified_at,printing_of_edition_id,verified_sale_count")
      .order("verified_sale_count", { ascending: false })
      .order("series", { ascending: true })
      .order("volume_number", { ascending: true }),
    focusedEditionId
      ? admin
        .from("manga_editions")
        .select("id,title,series,volume_number,language,publisher,isbn_13,edition_statement,printing_number,variant_name,collectible_type,cover_image_url,cover_source_url,cover_source_name,cover_verification_status,cover_verified_at,printing_of_edition_id")
        .eq("id", focusedEditionId)
        .maybeSingle()
      : Promise.resolve({ data: null }),
    focusedEditionId
      ? admin
        .from("price_observations")
        .select("id", { count: "exact", head: true })
        .eq("edition_id", focusedEditionId)
        .eq("match_status", "verified_match")
        .eq("sale_status", "confirmed")
      : Promise.resolve({ count: 0 }),
  ]);

  const queueRows = ((queueData ?? []) as QueueRow[]).map(mapQueueRow);

  // Every published cover, for the in-browser sharpness check.
  const { data: verifiedCoverData } = await admin
    .from("manga_editions")
    .select("id,title,series,volume_number,publisher,language,cover_image_url")
    .eq("cover_verification_status", "verified")
    .not("cover_image_url", "is", null)
    .order("series", { ascending: true })
    .order("volume_number", { ascending: true })
    .limit(5000);
  const qualityCovers: QualityCover[] = ((verifiedCoverData ?? []) as Array<{ id: string; title: string | null; series: string | null; volume_number: string | null; publisher: string | null; language: string | null; cover_image_url: string }>).map((row) => ({
    editionId: row.id, title: row.title, series: row.series, volumeNumber: row.volume_number,
    publisher: row.publisher, language: row.language, coverImageUrl: row.cover_image_url,
  }));
  const focusedEdition = focusedEditionResult.data as EditionRow | null;
  const focusedRow: CoverQueueRow | null = focusedEdition
    ? mapQueueRow({
      edition_id: focusedEdition.id,
      title: focusedEdition.title,
      series: focusedEdition.series,
      volume_number: focusedEdition.volume_number,
      language: focusedEdition.language,
      publisher: focusedEdition.publisher,
      isbn_13: focusedEdition.isbn_13,
      edition_statement: focusedEdition.edition_statement,
      printing_number: focusedEdition.printing_number,
      variant_name: focusedEdition.variant_name,
      collectible_type: focusedEdition.collectible_type,
      cover_image_url: focusedEdition.cover_image_url,
      cover_source_url: focusedEdition.cover_source_url,
      cover_source_name: focusedEdition.cover_source_name,
      cover_verification_status: focusedEdition.cover_verification_status ?? "missing",
      cover_verified_at: focusedEdition.cover_verified_at,
      printing_of_edition_id: focusedEdition.printing_of_edition_id,
      verified_sale_count: focusedSaleCountResult.count ?? 0,
    })
    : null;

  const editionIds = [...new Set([...queueRows.map((row) => row.editionId), ...(focusedRow ? [focusedRow.editionId] : [])])];
  const [{ data: candidateData }, { data: scanData }] = await Promise.all(editionIds.length ? [
    admin
      .from("cover_candidates")
      .select("id,edition_id,source_name,cover_image_url,source_record_url,candidate_title,candidate_publisher,candidate_language,candidate_isbn_13,match_score,match_confidence,match_reasons,discovered_at")
      .in("edition_id", editionIds)
      .eq("status", "pending")
      .order("match_score", { ascending: false })
      .order("discovered_at", { ascending: false }),
    admin.from("cover_candidate_scans").select("edition_id,scanned_at,source_warnings")
      .in("edition_id", editionIds).order("scanned_at", { ascending: false }).limit(1000),
  ] : [Promise.resolve({ data: [] }), Promise.resolve({ data: [] })]);

  const lastScan = new Map<string, { scanned_at: string; source_warnings: string[] | null }>();
  for (const scan of scanData ?? []) if (!lastScan.has(scan.edition_id)) lastScan.set(scan.edition_id, scan);
  for (const row of [...queueRows, ...(focusedRow ? [focusedRow] : [])]) {
    row.lastScanAt = lastScan.get(row.editionId)?.scanned_at ?? null;
    row.lastScanNotes = lastScan.get(row.editionId)?.source_warnings ?? [];
  }

  const candidates: CoverCandidateRow[] = ((candidateData ?? []) as CandidateRow[]).map((candidate) => ({
    id: candidate.id,
    editionId: candidate.edition_id,
    sourceName: candidate.source_name,
    coverImageUrl: candidate.cover_image_url,
    sourceRecordUrl: candidate.source_record_url,
    candidateTitle: candidate.candidate_title,
    candidatePublisher: candidate.candidate_publisher,
    candidateLanguage: candidate.candidate_language,
    candidateIsbn13: candidate.candidate_isbn_13,
    matchScore: candidate.match_score,
    matchConfidence: candidate.match_confidence,
    matchReasons: candidate.match_reasons ?? [],
    discoveredAt: candidate.discovered_at,
  }));

  // Approved covers from Open Library / Google Books, re-checked against the
  // publisher sources added since (lib/coverUpgrade.ts). Shown only once a
  // different source has offered an image; the current cover stays public.
  const { data: upgradeEditionData } = await admin
    .from("manga_editions")
    .select("id,title,series,volume_number,language,publisher,isbn_13,edition_statement,printing_number,variant_name,collectible_type,cover_image_url,cover_source_url,cover_source_name,cover_verification_status,cover_verified_at,printing_of_edition_id")
    .eq("is_verified", true).eq("cover_verification_status", "verified")
    .in("cover_source_name", [...UPGRADEABLE_COVER_SOURCES])
    .is("printing_of_edition_id", null).not("isbn_13", "is", null)
    .limit(1000);
  const upgradeEditions = ((upgradeEditionData ?? []) as EditionRow[]).filter((row) => row.collectible_type !== "zasshi");
  const upgradeIds = upgradeEditions.map((row) => row.id);
  const [{ data: upgradeCandidateData }, { data: upgradeScanData }] = await Promise.all(upgradeIds.length ? [
    admin.from("cover_candidates")
      .select("id,edition_id,source_name,cover_image_url,source_record_url,candidate_title,candidate_publisher,candidate_language,candidate_isbn_13,match_score,match_confidence,match_reasons,discovered_at")
      .in("edition_id", upgradeIds).eq("status", "pending")
      .not("source_name", "in", `(${UPGRADEABLE_COVER_SOURCES.map((name) => `"${name}"`).join(",")})`)
      .order("match_score", { ascending: false }),
    admin.from("cover_candidate_scans").select("edition_id,scanned_at").in("edition_id", upgradeIds).order("scanned_at", { ascending: false }),
  ] : [Promise.resolve({ data: [] }), Promise.resolve({ data: [] })]);
  const upgradeLastScan = new Map<string, string>();
  for (const scan of upgradeScanData ?? []) if (!upgradeLastScan.has(scan.edition_id)) upgradeLastScan.set(scan.edition_id, scan.scanned_at);
  const upgradeDue = upgradeEditions.filter((row) => isCoverUpgradeDue(upgradeLastScan.get(row.id), COVER_PROVIDERS_CHANGED_AT)).length;
  const upgradeCandidates: CoverCandidateRow[] = ((upgradeCandidateData ?? []) as CandidateRow[])
    .filter((candidate) => upgradeEditions.find((row) => row.id === candidate.edition_id)?.cover_image_url !== candidate.cover_image_url)
    .map((candidate) => ({
      id: candidate.id, editionId: candidate.edition_id, sourceName: candidate.source_name, coverImageUrl: candidate.cover_image_url,
      sourceRecordUrl: candidate.source_record_url, candidateTitle: candidate.candidate_title, candidatePublisher: candidate.candidate_publisher,
      candidateLanguage: candidate.candidate_language, candidateIsbn13: candidate.candidate_isbn_13, matchScore: candidate.match_score,
      matchConfidence: candidate.match_confidence, matchReasons: candidate.match_reasons ?? [], discoveredAt: candidate.discovered_at,
    }));
  const upgradeRows: CoverQueueRow[] = upgradeEditions
    .filter((row) => upgradeCandidates.some((candidate) => candidate.editionId === row.id))
    .map((row) => mapQueueRow({ ...row, edition_id: row.id, cover_verification_status: row.cover_verification_status ?? "verified", verified_sale_count: 0 }))
    .sort((left, right) => `${left.series} ${String(left.volumeNumber).padStart(4, "0")}`.localeCompare(`${right.series} ${String(right.volumeNumber).padStart(4, "0")}`));

  return (
    <main className="review-page catalogue-page">
      <header className="site-header">
        <Link className="brand" href="/" aria-label="RAR Index home"><span className="brand-mark">R</span><span>RAR</span><em>Index</em></Link>
        <Link className="header-note" href="/coverage-dashboard">Coverage dashboard -&gt;</Link>
        <Link className="header-note" href="/catalogue-review">Catalogue review -&gt;</Link>
        <Link className="header-note" href="/data-readiness">Data readiness -&gt;</Link>
        <StaffNav current="/cover-review" />
      </header>
      <section className="review-hero catalogue-hero">
        <div>
          <p className="eyebrow">Repeatable cover sourcing</p>
          <h1>Cover review</h1>
          <p>Source, record, and publish exact-edition cover art. A cover only shows publicly once it is verified against a publisher or licensed catalogue record — candidates and rejections stay staff-only, and every decision is kept in an audit trail.</p>
        </div>
        <div className="queue-total"><strong>{queueRows.length}</strong><span>editions without a verified cover</span></div>
      </section>
      <section className="catalogue-content">
        {/* The ISBN-based book-cover finder does not apply to magazine issues.
            Keep current seller photos separate from catalogue cover decisions. */}
        <CataloguePhotoButton />
        <CoverQualityCheck covers={qualityCovers} />
        <CoverReviewClient rows={queueRows} focusedRow={focusedRow} candidates={candidates} upgrade={{ rows: upgradeRows, candidates: upgradeCandidates, due: upgradeDue }} />
      </section>
    </main>
  );
}
