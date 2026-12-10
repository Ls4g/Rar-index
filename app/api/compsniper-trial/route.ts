import { getSupabaseAdmin } from "@/lib/supabaseAdmin";
import { isStaffRequest } from "@/lib/staffSession";
import { loadActiveScoutRules } from "@/lib/scoutRules";
import { autoDismissReasons, buildTitleSearchOutcomeRow, rowDisqualification, type IntakeEdition } from "@/lib/apifyListingIntake";
import { titleVolumeLanguageMangaQuery } from "@/lib/apifySoldSearch";
import { compSniperHistory, compSniperItemStillListed, compSniperKey, compSniperKeyProblem, compSniperSold, compSniperUsage, CompSniperError, historyRowAsSold, type CompSniperSoldRow } from "@/lib/compSniper";

// CompSniper TRIAL (10 Dec 2026). Read-only: it searches CompSniper for a few
// unpriced vol 1-3 editions, runs every row through RAR's own matcher and
// auto-dismiss rules, and reports what WOULD have happened -- nothing is
// queued, written or verified. It answers three questions before RAR commits
// to CompSniper: how many usable sales does it find per book compared with
// the 90-day window RAR has now, how many are older than 90 days, and do the
// older listings' eBay pages still exist (RAR only verifies a sale with a
// working original listing).

export const maxDuration = 300;

const EDITION_COLUMNS =
  "id,title,series,volume_number,language,isbn_13,publisher,format,printing_number,edition_statement,variant_name,collectible_type,issue_year,issue_number_label,cumulative_issue_no";
const MAX_EDITIONS = 5;
const OLD_LINK_SAMPLE = 3;
const HISTORY_PAGES = 2;
const HISTORY_LINK_SAMPLE = 4;
const DAY = 86_400_000;

function isoDate(time: number) {
  return new Date(time).toISOString().slice(0, 10);
}

export async function POST(request: Request) {
  if (!(await isStaffRequest(request))) return Response.json({ error: "Staff sign-in is required." }, { status: 401 });
  const key = compSniperKey();
  if (!key) return Response.json({ error: `${compSniperKeyProblem()} The trial did not run.` }, { status: 503 });

  const body = await request.json().catch(() => ({})) as { editionIds?: string[] };
  const admin = getSupabaseAdmin();

  let editions: IntakeEdition[];
  if (Array.isArray(body.editionIds) && body.editionIds.length) {
    const { data, error } = await admin.from("manga_editions").select(EDITION_COLUMNS).in("id", body.editionIds.slice(0, MAX_EDITIONS));
    if (error) return Response.json({ error: error.message }, { status: 500 });
    editions = (data ?? []) as unknown as IntakeEdition[];
  } else {
    // Default sample: English vol 1-3 editions with fewer than 3 verified
    // sales, from the series that already sell most (so a search should find
    // something), one per series.
    const { data: candidates, error } = await admin.from("manga_editions").select(EDITION_COLUMNS)
      .eq("language", "English").is("printing_of_edition_id", null).in("volume_number", ["1", "2", "3"]).not("isbn_13", "is", null);
    if (error) return Response.json({ error: error.message }, { status: 500 });
    const ids = (candidates ?? []).map((row) => row.id as string);
    const { data: sales } = await admin.from("price_observations").select("edition_id").eq("match_status", "verified_match").in("edition_id", ids);
    const perEdition = new Map<string, number>();
    for (const sale of sales ?? []) perEdition.set(sale.edition_id as string, (perEdition.get(sale.edition_id as string) ?? 0) + 1);
    const perSeries = new Map<string, number>();
    for (const row of candidates ?? []) perSeries.set(String(row.series), (perSeries.get(String(row.series)) ?? 0) + (perEdition.get(row.id as string) ?? 0));
    const seen = new Set<string>();
    editions = ((candidates ?? []) as unknown as IntakeEdition[])
      .filter((row) => (perEdition.get(row.id) ?? 0) < 3)
      .sort((a, b) => (perSeries.get(String(b.series)) ?? 0) - (perSeries.get(String(a.series)) ?? 0))
      .filter((row) => !seen.has(String(row.series)) && Boolean(seen.add(String(row.series))))
      .slice(0, MAX_EDITIONS);
  }

  const rules = await loadActiveScoutRules(admin);
  const usageBefore = await compSniperUsage(key);
  const now = Date.now();
  const results = [];
  for (const edition of editions) {
    const keyword = titleVolumeLanguageMangaQuery(edition);
    const label = `${edition.series} Vol ${edition.volume_number} (${edition.language})`;
    if (!keyword) { results.push({ edition: label, error: "No searchable title, volume and language." }); continue; }
    try {
      const sold = await compSniperSold(keyword, key);
      const itemIds = sold.rows.map((row) => String(row.itemId ?? "")).filter(Boolean);
      const { data: known } = itemIds.length
        ? await admin.from("listing_outcomes").select("external_id").in("external_id", itemIds)
        : { data: [] };
      const knownIds = new Set((known ?? []).map((row) => String(row.external_id)));
      const counts = { returned: sold.rows.length, unusable: 0, autoDismissed: 0, alreadyInRar: 0, wouldQueue: 0, bestOfferPricesFound: 0 };
      const ages = { within90Days: 0, days90To365: 0, overAYear: 0, noDate: 0 };
      const wouldQueueOld: string[] = [];
      const examples: Array<{ title: string; price: string; soldOn: string | null; verdict: string }> = [];
      for (const row of sold.rows) {
        const ended = row.endedAt ? Date.parse(row.endedAt) : NaN;
        const age = Number.isFinite(ended) ? (now - ended) / DAY : null;
        if (age === null) ages.noDate += 1; else if (age <= 90) ages.within90Days += 1; else if (age <= 365) ages.days90To365 += 1; else ages.overAYear += 1;
        if (row.acceptedOfferPrice) counts.bestOfferPricesFound += 1;
        let verdict: string;
        const unusable = rowDisqualification(row);
        if (unusable) { counts.unusable += 1; verdict = `unusable: ${unusable.why}`; }
        else if (knownIds.has(String(row.itemId))) { counts.alreadyInRar += 1; verdict = "already in RAR"; }
        else {
          const built = buildTitleSearchOutcomeRow(row, edition, rules, "trial");
          const reasons = autoDismissReasons(built.match_assessment as { conflicts: string[] }, row.title ?? "", edition);
          if (reasons.length) { counts.autoDismissed += 1; verdict = `auto-dismissed: ${reasons.join(", ")}`; }
          else {
            counts.wouldQueue += 1;
            verdict = "would go to your review";
            if (age !== null && age > 90 && row.itemId) wouldQueueOld.push(String(row.itemId));
          }
        }
        if (examples.length < 12) examples.push({ title: String(row.title ?? "").slice(0, 110), price: `${row.soldPrice ?? "?"} ${row.soldCurrency ?? ""}`.trim(), soldOn: row.endedAt ?? null, verdict });
      }
      // Do eBay pages for leads older than 90 days still exist? (A few, to keep the cost small.)
      const oldLinks: Record<string, string> = {};
      for (const itemId of wouldQueueOld.slice(0, OLD_LINK_SAMPLE)) oldLinks[itemId] = await compSniperItemStillListed(itemId, key);

      // 3-year history, put through the same matcher. Only rows older than
      // 90 days matter here: newer ones the normal search already finds.
      let history: Record<string, unknown> | null = null;
      try {
        const raw: Array<Record<string, unknown>> = [];
        for (let page = 1; page <= HISTORY_PAGES; page += 1) {
          const past = await compSniperHistory(keyword, key, isoDate(now - 3 * 365 * DAY + DAY), isoDate(now), page);
          raw.push(...past.rows);
          if (past.rows.length < 50) break;
        }
        const tally = { rows: raw.length, aggregates: 0, missingTitleOrLink: 0, unusable: 0, autoDismissed: 0, alreadyInRar: 0, wouldReview: 0, wouldReviewOlderThan90Days: 0, wouldReviewOverAYear: 0 };
        const reviewable: CompSniperSoldRow[] = [];
        const historyIds = raw.map((row) => historyRowAsSold(row, keyword)?.itemId).filter((id): id is string => Boolean(id));
        const { data: knownHistory } = historyIds.length ? await admin.from("listing_outcomes").select("external_id").in("external_id", historyIds) : { data: [] };
        const knownHistoryIds = new Set((knownHistory ?? []).map((row) => String(row.external_id)));
        const historyExamples: Array<{ title: string; price: string; soldOn: string | null; verdict: string }> = [];
        for (const entry of raw) {
          const row = historyRowAsSold(entry, keyword);
          if (!row) { tally.aggregates += 1; continue; }
          if (!row.title || !row.url) { tally.missingTitleOrLink += 1; continue; }
          let verdict: string;
          const unusable = rowDisqualification(row);
          if (unusable) { tally.unusable += 1; verdict = `unusable: ${unusable.why}`; }
          else if (knownHistoryIds.has(String(row.itemId))) { tally.alreadyInRar += 1; verdict = "already in RAR"; }
          else {
            const built = buildTitleSearchOutcomeRow(row, edition, rules, "trial");
            const reasons = autoDismissReasons(built.match_assessment as { conflicts: string[] }, row.title, edition);
            if (reasons.length) { tally.autoDismissed += 1; verdict = `auto-dismissed: ${reasons.join(", ")}`; }
            else {
              tally.wouldReview += 1;
              verdict = "would go to your review";
              const ended = row.endedAt ? Date.parse(row.endedAt) : NaN;
              if (Number.isFinite(ended) && now - ended > 90 * DAY) {
                tally.wouldReviewOlderThan90Days += 1;
                if (now - ended > 365 * DAY) tally.wouldReviewOverAYear += 1;
                reviewable.push(row);
              }
            }
          }
          if (historyExamples.length < 15 && verdict === "would go to your review") historyExamples.push({ title: row.title.slice(0, 110), price: `${row.soldPrice ?? "?"} ${row.soldCurrency ?? ""}`.trim(), soldOn: row.endedAt ?? null, verdict });
        }
        const historyLinks: Record<string, string> = {};
        for (const row of reviewable.slice(0, HISTORY_LINK_SAMPLE)) if (row.itemId) historyLinks[String(row.itemId)] = await compSniperItemStillListed(String(row.itemId), key);
        history = { ...tally, oldLinkCheck: historyLinks, fields: raw[0] ? Object.keys(raw[0]).slice(0, 25) : [], examples: historyExamples };
      } catch (error) {
        history = { error: error instanceof CompSniperError ? error.message : "History search failed." };
      }
      results.push({ edition: label, editionId: edition.id, keyword, totalOnEbay: sold.totalResults, counts, ages, oldLinkCheck: oldLinks, threeYearHistory: history, examples });
    } catch (error) {
      results.push({ edition: label, editionId: edition.id, keyword, error: error instanceof CompSniperError ? error.message : "Search failed." });
      if (error instanceof CompSniperError && (error.code === "quota_exceeded" || error.status === 401)) break;
    }
  }
  const usageAfter = await compSniperUsage(key);
  return Response.json({ ok: true, wroteNothing: true, editionsTried: results.length, results, usageBefore, usageAfter });
}
