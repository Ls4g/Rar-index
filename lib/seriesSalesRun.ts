import type { SupabaseClient } from "@supabase/supabase-js";
import { loadActiveScoutRules } from "@/lib/scoutRules";
import type { IntakeEdition } from "@/lib/apifyListingIntake";
import { hasSearchReserve, MIN_REMAINING_USD, readApifyBudget, SEARCH_DAYS, type ApifyBudget } from "@/lib/apifySoldSearch";
import { seriesKey } from "@/lib/editionPriceCoverage";
import { seriesVolumeCap } from "@/lib/seriesVolumeFocus";
import {
  MAX_SERIES_SEARCH_CHARGE_USD,
  SERIES_SEARCH_COOLDOWN_HOURS,
  SERIES_SEARCH_RESULTS,
  planSeriesQueue,
  runSeriesSoldSearch,
  seriesSearchQuery,
  writeSeriesQueue,
} from "@/lib/seriesSoldSearch";

// One series-line sold search, end to end: pick the spelling and publisher,
// claim the cooldown, run the paid search, queue what names one RAR volume.
// Shared by the staff buttons on /price-coverage and the nightly run, so both
// spend money under exactly the same guards (balance reserve, per-run dollar
// ceiling, atomic 12-hour claim). Discovery only: nothing here verifies a sale.

const EDITION_COLUMNS =
  "id,title,series,volume_number,language,isbn_13,publisher,format,printing_number,edition_statement,variant_name,collectible_type,issue_year,issue_number_label,cumulative_issue_no";
const EBAY_SOLD_SOURCE_NAME = "eBay Sold";

export type SeriesSearchResult = {
  httpStatus: number;
  body: Record<string, unknown> & { ok?: true; error?: string; label?: string; summary?: string; queued?: number; found?: number; spentUsd?: number; remainingUsd?: number; alreadySearched?: boolean };
};

const fail = (httpStatus: number, error: string): SeriesSearchResult => ({ httpStatus, body: { error } });

export async function searchSeriesLine(
  admin: SupabaseClient,
  token: string,
  rawSeries: string,
  rawLanguage: string,
  options: { budget?: ApifyBudget } = {},
): Promise<SeriesSearchResult> {
  const key = seriesKey(rawSeries);
  const language = /^japanese$/i.test(rawLanguage.trim()) ? "Japanese" : /^english$/i.test(rawLanguage.trim()) ? "English" : "";
  if (!key || !language) return fail(400, "Choose a series and English or Japanese.");

  // ilike without wildcards is a case-insensitive equality; escape any the
  // name happens to contain, then compare exactly in code as the filter does.
  const pattern = key.replace(/[\\%_]/g, (match) => `\\${match}`);
  const { data: found, error: editionError } = await admin.from("manga_editions")
    .select(EDITION_COLUMNS).ilike("series", pattern).eq("language", language);
  if (editionError) return fail(500, "The series could not be read.");
  const editions = ((found ?? []) as unknown as IntakeEdition[])
    .filter((edition) => seriesKey(edition.series) === key && edition.collectible_type !== "zasshi");
  if (!editions.length) return fail(404, `RAR has no ${language} volumes of that series.`);

  // Search under the spelling the catalogue uses most.
  const spellings = new Map<string, number>();
  for (const edition of editions) {
    const name = (edition.series ?? "").trim();
    spellings.set(name, (spellings.get(name) ?? 0) + 1);
  }
  const label = [...spellings.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0][0];
  const publishers = new Map<string, number>();
  for (const edition of editions) {
    const name = (edition.publisher ?? "").trim();
    if (name) publishers.set(name, (publishers.get(name) ?? 0) + 1);
  }
  const publisher = [...publishers.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]?.[0] ?? null;
  // An omnibus line keeps omnibus listings; any other line drops them.
  const omnibusLine = editions.some((edition) =>
    /\bomnibus\b|\b[2-4]\s*-?\s*in\s*-?\s*(?:1|one)\b/i.test(`${edition.title ?? ""} ${edition.format ?? ""} ${edition.edition_statement ?? ""} ${edition.variant_name ?? ""}`));
  const query = seriesSearchQuery(label, language, publisher, { omnibusLine });
  if (!query) return fail(400, "That series cannot be searched.");

  let budget = options.budget;
  if (!budget) {
    try {
      budget = await readApifyBudget(token);
    } catch {
      return fail(502, "Apify would not report the account balance, so no search was started.");
    }
  }
  const before: ApifyBudget = budget;
  if (!hasSearchReserve(before, MAX_SERIES_SEARCH_CHARGE_USD)) {
    return fail(402, `Only $${before.remainingUsd.toFixed(2)} is left on the Apify account. A series search needs $${(MIN_REMAINING_USD + MAX_SERIES_SEARCH_CHARGE_USD).toFixed(2)} so the $${MIN_REMAINING_USD.toFixed(2)} reserve stays untouched.`);
  }

  const { data: sourceRow, error: sourceError } = await admin
    .from("sources").select("id").eq("name", EBAY_SOLD_SOURCE_NAME).maybeSingle();
  if (sourceError || !sourceRow?.id) return fail(500, `The "${EBAY_SOLD_SOURCE_NAME}" source is missing, so nothing could be queued.`);

  const { data: claimed, error: claimError } = await admin.rpc("claim_series_sold_search", {
    p_series_key: key,
    p_language: language,
    p_search_query: query,
    p_cooldown_hours: SERIES_SEARCH_COOLDOWN_HOURS,
  });
  if (claimError) return fail(503, "The search cost guard is unavailable, so no Apify run was started.");
  if (!claimed) {
    return {
      httpStatus: 200,
      body: {
        ok: true, alreadySearched: true, found: 0, queued: 0, label, language,
        summary: `${label} (${language}) was searched within the last ${SERIES_SEARCH_COOLDOWN_HOURS} hours. No new paid search was started; its findings are below.`,
      },
    };
  }

  async function finish(status: "succeeded" | "failed", resultCount: number | null, queuedCount: number | null, error: string | null = null) {
    const { error: logError } = await admin.from("series_sold_search_cooldowns").update({
      last_finished_at: new Date().toISOString(),
      last_status: status,
      last_result_count: resultCount,
      last_queued_count: queuedCount,
      last_error: error?.slice(0, 500) ?? null,
    }).eq("series_key", key).eq("language", language);
    if (logError) console.error("Series search log could not be updated:", logError.message);
  }

  let rows;
  try {
    rows = await runSeriesSoldSearch(token, query, SEARCH_DAYS);
  } catch (error) {
    const message = error instanceof Error ? error.message : "The search failed.";
    await finish("failed", null, null, message);
    return fail(502, message);
  }

  let written;
  let plan;
  try {
    const rules = await loadActiveScoutRules(admin);
    plan = planSeriesQueue(rows, query, editions, rules, sourceRow.id as string, undefined, seriesVolumeCap(key));
    written = await writeSeriesQueue(admin, plan, "RAR Auto-Triage");
  } catch (error) {
    const message = error instanceof Error ? error.message : "The listings could not be queued.";
    await finish("failed", rows.length, null, message);
    return fail(500, message);
  }
  await finish("succeeded", rows.length, written.queued);

  const after = await readApifyBudget(token).catch(() => before);
  const dropped = Object.values(plan.dropCounts).reduce((sum, count) => sum + count, 0);
  const volumes = written.volumes;
  const lots = plan.dropCounts.no_volume ?? 0;
  const notInRar = plan.dropCounts.volume_not_in_rar ?? 0;
  const outsideFocus = plan.dropCounts.outside_focus ?? 0;
  const skipped = [
    lots ? `${lots} named no single volume (lots, sets or no number)` : "",
    notInRar ? `${notInRar} named a volume RAR doesn't have` : "",
    outsideFocus ? `${outsideFocus} were past vol. ${seriesVolumeCap(key)} (focus on early volumes for now)` : "",
    written.autoDismissed ? `${written.autoDismissed} auto-dismissed (other language, magazine, lot, special edition, other JoJo part or trading cards)` : "",
    written.alreadyKnown ? `${written.alreadyKnown} already in RAR` : "",
  ].filter(Boolean).join("; ");
  return {
    httpStatus: 200,
    body: {
      ok: true,
      label,
      language,
      query,
      resultCap: SERIES_SEARCH_RESULTS,
      found: rows.length,
      queued: written.queued,
      autoDismissed: written.autoDismissed,
      alreadyKnown: written.alreadyKnown,
      dropped,
      dropCounts: plan.dropCounts,
      volumes,
      spentUsd: Number((after.usedUsd - before.usedUsd).toFixed(4)),
      remainingUsd: Number(after.remainingUsd.toFixed(2)),
      summary: rows.length
        ? `Searched “${query}”: ${rows.length} results. ${written.queued ? `${written.queued} new listing${written.queued === 1 ? "" : "s"} queued for vol. ${volumes.join(", ")}.` : "None new to check."}${skipped ? ` Skipped: ${skipped}.` : ""}`
        : `No sold-listing results for "${query}" in the last ${SEARCH_DAYS} days.`,
    },
  };
}

/** Several lines one after another, stopping at the first money or guard problem so nothing overspends. */
export async function searchSeriesLines(
  admin: SupabaseClient,
  token: string,
  lines: Array<{ series: string; language: string }>,
  deadlineMs = Number.POSITIVE_INFINITY,
) {
  const results: Array<{ series: string; language: string } & SeriesSearchResult> = [];
  let stopped: string | null = null;
  for (const line of lines) {
    if (Date.now() > deadlineMs) { stopped = "Stopped early to stay inside the time limit; the rest can run next time."; break; }
    const result = await searchSeriesLine(admin, token, line.series, line.language);
    results.push({ ...line, ...result });
    // 402 (reserve) and 502/503 (Apify or the cost guard unavailable) apply to
    // every later line too, so carrying on would only repeat the failure.
    if ([402, 502, 503].includes(result.httpStatus)) { stopped = result.body.error ?? "Stopped."; break; }
  }
  const ran = results.filter((result) => result.body.ok && !result.body.alreadySearched);
  return {
    results,
    stopped,
    searched: ran.length,
    found: ran.reduce((sum, result) => sum + (result.body.found ?? 0), 0),
    queued: ran.reduce((sum, result) => sum + (result.body.queued ?? 0), 0),
    spentUsd: Number(ran.reduce((sum, result) => sum + (result.body.spentUsd ?? 0), 0).toFixed(4)),
  };
}
