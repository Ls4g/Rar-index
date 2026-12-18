import { discoverCoverCandidates } from "@/lib/coverDiscovery";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";
import { isStaffRequest } from "@/lib/staffSession";
import { createGoogleBooksBatchGate } from "@/lib/coverProviderPolicy";
import { chooseCoverResearchBatch, COVER_PROVIDERS_CHANGED_AT } from "@/lib/coverResearchSchedule";
import { isCoverUpgradeCandidate, isCoverUpgradeDue, UPGRADEABLE_COVER_SOURCES } from "@/lib/coverUpgrade";
import { kodanshaRecordKind } from "@/lib/kodanshaRecord";

const MAX_BATCH_SIZE = 20;

type QueueEdition = {
  edition_id: string;
  title: string | null;
  series: string | null;
  volume_number: string | null;
  language: string | null;
  publisher: string | null;
  isbn_13: string | null;
  verified_sale_count: number;
  cover_image_url?: string | null;
};

function requestedLimit(value: unknown) {
  const parsed = typeof value === "number" ? value : Number(value);
  return Number.isFinite(parsed) ? Math.min(MAX_BATCH_SIZE, Math.max(1, Math.floor(parsed))) : MAX_BATCH_SIZE;
}

async function mapWithConcurrency<T, R>(items: T[], concurrency: number, work: (item: T) => Promise<R>) {
  const results = new Array<R>(items.length);
  let cursor = 0;
  async function worker() {
    while (cursor < items.length) {
      const index = cursor;
      cursor += 1;
      results[index] = await work(items[index]);
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, worker));
  return results;
}

// Upgrade checks are paced (see upgradePublishedCovers), so allow time for ten.
export const maxDuration = 120;

export async function POST(request: Request) {
  if (!(await isStaffRequest(request))) return Response.json({ error: "Staff credentials are required." }, { status: 401 });

  let payload: { limit?: unknown; editionId?: unknown; mode?: unknown } = {};
  try {
    payload = await request.json();
  } catch {
    // An empty body means the standard 20-edition batch.
  }

  const focusedEditionId = typeof payload.editionId === "string" ? payload.editionId.trim() : "";
  if (focusedEditionId && !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(focusedEditionId)) {
    return Response.json({ error: "Choose a valid edition to check." }, { status: 400 });
  }
  const limit = focusedEditionId ? 1 : payload.mode === "upgrade" ? Math.min(10, requestedLimit(payload.limit)) : requestedLimit(payload.limit);
  const admin = getSupabaseAdmin();
  const upgradeMode = !focusedEditionId && payload.mode === "upgrade";
  if (upgradeMode) return upgradePublishedCovers(admin, limit);
  const { data, error } = focusedEditionId
    ? await admin.from("manga_editions")
      .select("id,title,series,volume_number,language,publisher,isbn_13")
      .eq("id", focusedEditionId).maybeSingle()
    : await admin.from("cover_review_queue")
      .select("edition_id,title,series,volume_number,language,publisher,isbn_13,verified_sale_count")
      .not("isbn_13", "is", null)
      .order("verified_sale_count", { ascending: false })
      .order("series", { ascending: true })
      .limit(500);

  if (error) return Response.json({ error: error.message || "The cover queue could not be loaded." }, { status: 500 });
  if (focusedEditionId && !data) return Response.json({ error: "This edition no longer exists." }, { status: 404 });
  if (focusedEditionId && !(data as { isbn_13: string | null }).isbn_13) {
    return Response.json({ error: "This edition has no ISBN. Use manual cover correction instead." }, { status: 422 });
  }

  const queue = focusedEditionId
    ? [{ ...(data as { id: string; title: string | null; series: string | null; volume_number: string | null; language: string | null; publisher: string | null; isbn_13: string }), edition_id: focusedEditionId, verified_sale_count: 0 }]
    : (data ?? []) as QueueEdition[];
  const queueIds = queue.map((edition) => edition.edition_id);
  const [scanResult, pendingResult] = await Promise.all(queueIds.length ? [
    admin.from("cover_candidate_scans").select("edition_id,scanned_at")
      .in("edition_id", queueIds).order("scanned_at", { ascending: false }),
    admin.from("cover_candidates").select("edition_id").in("edition_id", queueIds).eq("status", "pending"),
  ] : [Promise.resolve({ data: [], error: null }), Promise.resolve({ data: [], error: null })]);
  if (scanResult.error || pendingResult.error) return Response.json({
    error: scanResult.error?.message || pendingResult.error?.message || "Previous cover checks could not be loaded.",
  }, { status: 500 });

  const lastScan = new Map<string, string>();
  for (const scan of scanResult.data ?? []) if (!lastScan.has(scan.edition_id)) lastScan.set(scan.edition_id, scan.scanned_at);
  const pendingIds = new Set((pendingResult.data ?? []).map((candidate) => candidate.edition_id));
  // A focused scan is an explicit staff request to compare alternatives for
  // an existing cover. Pending alternatives must not suppress that request.
  const schedule = chooseCoverResearchBatch(queue, focusedEditionId ? new Set<string>() : pendingIds, lastScan, limit);
  const editions = schedule.editions;
  const googleBooksGate = createGoogleBooksBatchGate(process.env.GOOGLE_BOOKS_API_KEY);
  // The queue view does not carry variant_name or printing_number, and a
  // provider that addresses covers by ISBN needs them: a variant shares its
  // ISBN with the plain edition, so an ISBN lookup returns knowingly wrong
  // artwork for it. Read for this batch only -- at most MAX_BATCH_SIZE rows.
  const editionIds = editions.map((edition) => edition.edition_id);
  const [variantResult, sourceResult] = await Promise.all(editions.length ? [
    admin.from("manga_editions").select("id,variant_name,printing_number").in("id", editionIds),
    admin.from("edition_sources").select("edition_id,source_record_url").in("edition_id", editionIds),
  ] : [Promise.resolve({ data: [], error: null }), Promise.resolve({ data: [], error: null })]);
  if (variantResult.error || sourceResult.error) return Response.json({ error: "Edition variants or publisher sources could not be read, so no covers were searched." }, { status: 500 });
  const variantRows = variantResult.data;
  const variants = new Map((variantRows ?? []).map((row) => [row.id as string, row]));
  const officialUrls = new Map<string, string[]>();
  for (const row of sourceResult.data ?? []) {
    if (typeof row.source_record_url !== "string" || !kodanshaRecordKind(row.source_record_url)) continue;
    const urls = officialUrls.get(row.edition_id) ?? [];
    urls.push(row.source_record_url);
    officialUrls.set(row.edition_id, urls);
  }

  const discovered = await mapWithConcurrency(editions, 4, async (edition) => {
    const variant = variants.get(edition.edition_id);
    const result = await discoverCoverCandidates({
      title: edition.title,
      series: edition.series,
      volumeNumber: edition.volume_number,
      language: edition.language,
      publisher: edition.publisher,
      isbn13: edition.isbn_13,
      variantName: (variant?.variant_name as string | null) ?? null,
      printingNumber: (variant?.printing_number as number | null) ?? null,
    }, googleBooksGate, officialUrls.get(edition.edition_id) ?? []);
    return { edition, ...result };
  });

  const rows = discovered.flatMap(({ edition, candidates }) => candidates.map((candidate) => ({
    edition_id: edition.edition_id,
    source_name: candidate.sourceName,
    external_id: candidate.externalId,
    cover_image_url: candidate.coverImageUrl,
    source_record_url: candidate.sourceRecordUrl,
    candidate_title: candidate.candidateTitle,
    candidate_publisher: candidate.candidatePublisher,
    candidate_language: candidate.candidateLanguage,
    candidate_isbn_13: candidate.candidateIsbn13,
    match_score: candidate.matchScore,
    match_confidence: candidate.matchConfidence,
    match_reasons: candidate.matchReasons,
    raw_payload: candidate.rawPayload,
  })));

  if (discovered.length) {
    const { error: scanInsertError } = await admin.from("cover_candidate_scans").insert(discovered.map(({ edition, candidates, errors, providerStates }) => ({
      edition_id: edition.edition_id,
      candidates_found: candidates.length,
      source_warnings: [
        ...errors,
        ...providerStates.filter((state) => state.message && state.status !== "failed"
          && (!candidates.length || state.message?.startsWith("Official publisher lists print ISBN")))
          .map((state) => `${state.sourceName}: ${state.message}`),
      ],
    })));
    if (scanInsertError) return Response.json({ error: scanInsertError.message || "The cover scan audit could not be saved." }, { status: 500 });
  }

  let queued = 0;
  if (rows.length) {
    const { data: inserted, error: insertError } = await admin
      .from("cover_candidates")
      .upsert(rows, { onConflict: "edition_id,source_name,external_id", ignoreDuplicates: true })
      .select("id");
    if (insertError) return Response.json({ error: insertError.message || "Cover candidates could not be queued." }, { status: 500 });
    queued = inserted?.length ?? 0;
  }

  return Response.json({
    ok: true,
    editionsScanned: editions.length,
    candidatesFound: rows.length,
    candidatesQueued: queued,
    awaitingReview: schedule.awaitingReview,
    recentlyChecked: schedule.recentlyChecked,
    dueRemaining: schedule.due - editions.length,
    noCandidateReasons: discovered.filter(({ candidates }) => candidates.length === 0).map(({ edition, providerStates }) => ({
      title: edition.title ?? edition.series ?? edition.edition_id,
      reasons: providerStates.map((state) => `${state.sourceName}: ${state.message ?? state.status}`),
    })),
    sourceWarnings: discovered.flatMap(({ edition, errors, providerStates }) => [
      ...errors,
      ...providerStates.filter((state) => state.message?.startsWith("Official publisher lists print ISBN"))
        .map((state) => `${state.sourceName}: ${state.message}`),
    ].map((message) => `${edition.title ?? edition.edition_id}: ${message}`)),
    providerSummary: {
      googleBooks: googleBooksGate.skipReason() ?? "checked",
      openLibrary: discovered.some(({ providerStates }) => providerStates.some((state) => state.sourceName === "Open Library" && state.status === "checked")) ? "checked" : "failed",
    },
  });
}

/**
 * Re-check approved covers that came from Open Library or Google Books
 * against every source, keeping only images from a different source
 * (lib/coverUpgrade.ts). The current cover stays public; a person chooses.
 */
async function upgradePublishedCovers(admin: ReturnType<typeof getSupabaseAdmin>, limit: number) {
  const { data, error } = await admin.from("manga_editions")
    .select("id,title,series,volume_number,language,publisher,isbn_13,variant_name,printing_number,cover_image_url,collectible_type")
    .eq("is_verified", true).eq("cover_verification_status", "verified")
    .in("cover_source_name", [...UPGRADEABLE_COVER_SOURCES])
    .is("printing_of_edition_id", null).not("isbn_13", "is", null)
    .order("series", { ascending: true }).order("volume_number", { ascending: true })
    .limit(1000);
  if (error) return Response.json({ error: error.message || "Published covers could not be loaded." }, { status: 500 });
  const pool = (data ?? []).filter((row) => row.collectible_type !== "zasshi");
  const ids = pool.map((row) => row.id as string);
  const [scanResult, sourceResult] = await Promise.all(ids.length ? [
    admin.from("cover_candidate_scans").select("edition_id,scanned_at").in("edition_id", ids).order("scanned_at", { ascending: false }),
    admin.from("edition_sources").select("edition_id,source_record_url").in("edition_id", ids),
  ] : [Promise.resolve({ data: [], error: null }), Promise.resolve({ data: [], error: null })]);
  if (scanResult.error || sourceResult.error) return Response.json({ error: "Previous cover checks could not be loaded." }, { status: 500 });
  const lastScan = new Map<string, string>();
  for (const scan of scanResult.data ?? []) if (!lastScan.has(scan.edition_id)) lastScan.set(scan.edition_id, scan.scanned_at);
  const due = pool.filter((row) => isCoverUpgradeDue(lastScan.get(row.id as string), COVER_PROVIDERS_CHANGED_AT));
  // A random pick, not the first N in series order: an edition whose source
  // keeps failing is never recorded as checked, so in fixed order the same
  // few blocked every click and the count stuck (149, 18 Dec 2026).
  const editions = [...due].sort(() => Math.random() - 0.5).slice(0, limit);
  const officialUrls = new Map<string, string[]>();
  for (const row of sourceResult.data ?? []) {
    if (typeof row.source_record_url !== "string" || !kodanshaRecordKind(row.source_record_url)) continue;
    officialUrls.set(row.edition_id, [...(officialUrls.get(row.edition_id) ?? []), row.source_record_url]);
  }

  // Google Books is not asked: its suggestions are never kept as an upgrade.
  // Two at a time: Simon & Schuster -- the sharpest source for VIZ, ~1400px
  // against Open Library's ~330px -- answers 429 after a handful of quick
  // requests.
  // One edition at a time with a 2.5s gap: at two in parallel Simon &
  // Schuster still refused 7 of 10 (429), leaving them unchecked.
  let first = true;
  const discovered = await mapWithConcurrency(editions, 1, async (edition) => {
    if (!first) await new Promise((resolve) => setTimeout(resolve, 2500));
    first = false;
    const result = await discoverCoverCandidates({
      title: edition.title, series: edition.series, volumeNumber: edition.volume_number,
      language: edition.language, publisher: edition.publisher, isbn13: edition.isbn_13,
      variantName: edition.variant_name ?? null, printingNumber: edition.printing_number ?? null,
    }, undefined, officialUrls.get(edition.id as string) ?? []);
    const kept = result.candidates.filter((candidate) => isCoverUpgradeCandidate(candidate, edition.cover_image_url ?? null));
    return { edition, kept, errors: result.errors };
  });

  // A scan only counts as done when every source answered. One that was
  // refused (a 429) is not recorded, so the next click asks again rather
  // than the edition being marked checked by a source that never replied.
  const completed = discovered.filter(({ errors }) => !errors.length);
  if (completed.length) {
    const { error: scanInsertError } = await admin.from("cover_candidate_scans").insert(completed.map(({ edition, kept, errors }) => ({
      edition_id: edition.id,
      candidates_found: kept.length,
      source_warnings: ["Upgrade check of an approved cover: only other sources' images are kept.", ...errors],
    })));
    if (scanInsertError) return Response.json({ error: scanInsertError.message || "The cover scan audit could not be saved." }, { status: 500 });
  }
  const rows = discovered.flatMap(({ edition, kept }) => kept.map((candidate) => ({
    edition_id: edition.id,
    source_name: candidate.sourceName,
    external_id: candidate.externalId,
    cover_image_url: candidate.coverImageUrl,
    source_record_url: candidate.sourceRecordUrl,
    candidate_title: candidate.candidateTitle,
    candidate_publisher: candidate.candidatePublisher,
    candidate_language: candidate.candidateLanguage,
    candidate_isbn_13: candidate.candidateIsbn13,
    match_score: candidate.matchScore,
    match_confidence: candidate.matchConfidence,
    match_reasons: candidate.matchReasons,
    raw_payload: candidate.rawPayload,
  })));
  let queued = 0;
  if (rows.length) {
    const { data: inserted, error: insertError } = await admin.from("cover_candidates")
      .upsert(rows, { onConflict: "edition_id,source_name,external_id", ignoreDuplicates: true }).select("id");
    if (insertError) return Response.json({ error: insertError.message || "Cover candidates could not be queued." }, { status: 500 });
    queued = inserted?.length ?? 0;
  }
  return Response.json({
    ok: true,
    mode: "upgrade",
    editionsScanned: editions.length,
    editionsWithBetterCover: discovered.filter(({ kept }) => kept.length).length,
    candidatesQueued: queued,
    retryLater: discovered.length - completed.length,
    // Which sources failed this click, so a source that is down (rather than
    // briefly busy) is visible instead of hidden behind "will be retried".
    failedSources: Object.fromEntries(Object.entries(discovered.flatMap(({ errors }) => errors.map((message) => message.split(":")[0])).reduce<Record<string, number>>((counts, name) => ({ ...counts, [name]: (counts[name] ?? 0) + 1 }), {}))),
    // One example error per failing source, not just the first overall.
    sampleError: [...new Map(discovered.flatMap(({ errors }) => errors).map((message) => [message.split(":")[0], message])).values()].join(" · ") || null,
    dueRemaining: due.length - completed.length,
  });
}
