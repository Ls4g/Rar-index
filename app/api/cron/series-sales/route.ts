import { runRecordedCron } from "@/lib/cronHeartbeat";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";
import { searchSeriesLines } from "@/lib/seriesSalesRun";
import { nightlySeriesLimit, pickDueSeries, seriesLinesFrom, type SeriesSearchLog } from "@/lib/seriesSearchSchedule";
import type { SupabaseClient } from "@supabase/supabase-js";

// Nightly series sold search. Discovery only.
//
// Picks the few series lines that are due (see lib/seriesSearchSchedule.ts:
// weekly for lines that keep turning up sales, monthly for thin ones) and
// runs the same paid search as the staff button, under the same balance
// reserve, dollar ceiling and cooldown. Found listings are queued at
// ended_pending_check; the morning listing-outcomes job asks eBay whether
// each sold, and a person still approves every sale on /price-coverage.
// Nothing here verifies a sale or publishes a price.
export const dynamic = "force-dynamic";
export const maxDuration = 300;

// One eBay search can take up to ~190 seconds (Apify's 180s run timeout plus
// writing), so a new one only starts while at least that much of the 300s
// limit is left. 9 Dec 2026: searches took ~70s each and a batch timed out.
const DEADLINE_MS = 95_000;
// vercel.json runs this job three times a night, each taking its share of
// SERIES_NIGHTLY_LIMIT, so the nightly total stays at the limit.
const NIGHTLY_SLOTS = 3;

async function readVerifiedEditions(admin: SupabaseClient) {
  const rows: Array<{ series: string | null; language: string | null; collectible_type: string | null; record_kind: string | null }> = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await admin.from("manga_editions")
      .select("series,language,collectible_type,record_kind").eq("is_verified", true)
      .order("id", { ascending: true }).range(from, from + 999);
    if (error) throw new Error(`manga_editions could not be read: ${error.message}`);
    rows.push(...(data ?? []));
    if ((data ?? []).length < 1000) return rows;
  }
}

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return Response.json({ error: "Unauthorised." }, { status: 401 });
  }
  const startedAt = Date.now();
  return runRecordedCron("series-sales", getSupabaseAdmin, async (admin) => {
    const limit = nightlySeriesLimit(process.env.SERIES_NIGHTLY_LIMIT);
    if (!limit) return Response.json({ ok: true, configured: false, seriesSearched: 0, queued: 0 });
    const token = process.env.APIFY_TOKEN;
    if (!token) return Response.json({ ok: false, error: "Apify is not configured." }, { status: 503 });

    const [editions, logResult] = await Promise.all([
      readVerifiedEditions(admin),
      admin.from("series_sold_search_cooldowns").select("series_key,language,last_started_at,last_status,last_queued_count"),
    ]);
    if (logResult.error) throw new Error(`series_sold_search_cooldowns could not be read: ${logResult.error.message}`);
    const lines = seriesLinesFrom(editions.filter((edition) =>
      edition.collectible_type !== "zasshi" && (edition.record_kind ?? "publication") === "publication"));
    const due = pickDueSeries(lines, (logResult.data ?? []) as SeriesSearchLog[], Math.ceil(limit / NIGHTLY_SLOTS));
    if (!due.length) return Response.json({ ok: true, configured: true, seriesSearched: 0, queued: 0, found: 0, spentUsd: 0 });

    const run = await searchSeriesLines(admin, token,
      due.map((line) => ({ series: line.key, language: line.language })), startedAt + DEADLINE_MS);
    const failed = run.results.filter((result) => !result.body.ok).length;
    return Response.json({
      ok: failed === 0 && !run.stopped,
      configured: true,
      seriesSearched: run.searched,
      found: run.found,
      queued: run.queued,
      spentUsd: run.spentUsd,
      failed,
      // Labels and counts only; no listing payloads or provider text.
      lines: run.results.map((result) => ({ series: result.body.label ?? result.series, language: result.language, queued: result.body.queued ?? 0, ok: Boolean(result.body.ok) })),
    }, { status: failed && !run.searched ? 502 : 200 });
  });
}
