import type { SupabaseClient } from "@supabase/supabase-js";
import {
  autoDismissedOutcomeRow,
  autoDismissReasons,
  buildTitleSearchOutcomeRow,
  rowDisqualification,
  searchableSeriesName,
  type ApifyEbayRow,
  type IntakeEdition,
  type OutcomeInsert,
} from "./apifyListingIntake.ts";
import { hasMatchingVolume } from "./liveListings.ts";
import type { ScoutRule } from "./scoutRules.ts";

// Sold-listing search for a whole series line at once ("Dr. STONE English
// manga", no volume), the sales-side twin of the catalogue series batch.
//
// One paid search returns listings for many volumes. Each result is attached
// to a volume only when its title names exactly one volume that RAR holds in
// this series and language; everything else is dropped, never guessed. A
// queued row is a provisional title-search lead at `ended_pending_check`,
// exactly like the per-edition title search: eBay's item data or a person
// still decides whether it sold, and a person still confirms the edition
// (ISBN, publisher, printing, binding) before anything becomes evidence.

export const SERIES_SEARCH_RESULTS = 50;
// About $0.0048 a result on the current actor, so 50 results is ~$0.24.
export const MAX_SERIES_SEARCH_CHARGE_USD = 0.25;
export const SERIES_SEARCH_COOLDOWN_HOURS = 12;

// The publisher as sellers write it: "Dark Horse", "VIZ", "Kodansha".
export function sellerPublisherName(publisher: string | null | undefined): string | null {
  const name = String(publisher ?? "")
    .replace(/\b(comics|media|publishing|entertainment|editions?|books|inc\.?|ltd\.?|llc|co\.?)\b/gi, "")
    .replace(/[,.]+$/g, "")
    .replace(/\s+/g, " ")
    .trim();
  return name.length >= 2 ? name : null;
}

/**
 * 'Astro Boy (manga,English,"Dark Horse") -japanese -omnibus -vhs -dvd
 * -figure -toy': the series name, an eBay any-of group (a title needs only
 * one of those words), then words that drop a title outright.
 *
 * History: "<series> <language> manga" needed both words and missed titles
 * like "Astro Boy Vol 5 Dark Horse Tezuka". Adding "vol" to the group (2 Dec)
 * let in every Japanese listing, since they all say "Vol.": Astro Boy queued
 * 11 results on 3 Dec and all 11 were the wrong book (Japanese Sun/Kappa
 * Comics, omnibus volumes, a VHS tape, a figure). So "vol" is gone and the
 * exclusions are added (3 Dec 2026). "-japanese" applies to English lines
 * only (it also drops the odd "Japanese manga in English" listing, a known
 * trade-off); "-omnibus" only when the RAR line is not itself an omnibus.
 */
const ALWAYS_EXCLUDED = ["vhs", "dvd", "figure", "toy"];

export function seriesSearchQuery(
  series: string,
  language: string,
  publisher?: string | null,
  options: { omnibusLine?: boolean } = {},
): string | null {
  const name = searchableSeriesName(series).replace(/[(),]/g, " ").replace(/\s+/g, " ").trim();
  const lang = language.trim();
  if (!name || !/^(English|Japanese)$/i.test(lang)) return null;
  const languageWord = lang[0].toUpperCase() + lang.slice(1).toLowerCase();
  const terms = ["manga", languageWord];
  const house = sellerPublisherName(publisher)?.replace(/[(),"]/g, " ").replace(/\s+/g, " ").trim();
  if (house && !terms.some((term) => term.toLowerCase() === house.toLowerCase())) terms.push(/\s/.test(house) ? `"${house}"` : house);
  const excluded = [
    ...(languageWord === "English" ? ["japanese"] : []),
    ...(options.omnibusLine ? [] : ["omnibus"]),
    ...ALWAYS_EXCLUDED,
  ];
  return `${name} (${terms.join(",")}) ${excluded.map((word) => `-${word}`).join(" ")}`;
}

export type SeriesVolumeMatch =
  | { kind: "volume"; edition: IntakeEdition }
  | { kind: "drop"; code: "no_volume" | "volume_not_in_rar" | "several_editions"; why: string };

/**
 * The one RAR edition in this series line whose volume the title names.
 *
 * Several editions can share a volume number in one line (two publishers, or
 * two printings of one ISBN). Choosing between them is a person's call, so
 * that case is dropped rather than assigned.
 */
export function matchSeriesVolume(title: string, editions: IntakeEdition[]): SeriesVolumeMatch {
  const numbered = editions.filter((edition) => String(edition.volume_number ?? "").trim());
  const hits = numbered.filter((edition) => hasMatchingVolume(title, edition.volume_number ?? null));
  if (!hits.length) {
    const namesAVolume = /\b(?:vol(?:ume)?\.?|book)\s*\d+\b|#\s*\d+\b/i.test(title);
    return namesAVolume
      ? { kind: "drop", code: "volume_not_in_rar", why: "names a volume RAR does not catalogue in this line" }
      : { kind: "drop", code: "no_volume", why: "names no single volume" };
  }
  const volumes = new Set(hits.map((edition) => String(Number(edition.volume_number))));
  if (volumes.size > 1) return { kind: "drop", code: "no_volume", why: "names more than one volume" };
  if (hits.length > 1) return { kind: "drop", code: "several_editions", why: "RAR has more than one edition of that volume in this line" };
  return { kind: "volume", edition: hits[0] };
}

export type SeriesQueuePlan = {
  toInsert: OutcomeInsert[];
  /** Volume number of each queued row, by eBay item id. */
  volumeByItem: Record<string, string>;
  toDismiss: { row: OutcomeInsert; reasons: string[] }[];
  dropCounts: Record<string, number>;
  dropReasons: string[];
  volumes: Record<string, number>;
};

/** Pure: decide what to do with each row. Writes nothing. */
export function planSeriesQueue(
  rows: ApifyEbayRow[],
  query: string,
  editions: IntakeEdition[],
  rules: ScoutRule[],
  sourceId: string,
  nowIso = new Date().toISOString(),
  maxVolume: number | null = null,
): SeriesQueuePlan {
  const plan: SeriesQueuePlan = { toInsert: [], volumeByItem: {}, toDismiss: [], dropCounts: {}, dropReasons: [], volumes: {} };
  const drop = (code: string, why: string) => {
    plan.dropCounts[code] = (plan.dropCounts[code] ?? 0) + 1;
    if (!plan.dropReasons.includes(why)) plan.dropReasons.push(why);
  };
  const seen = new Set<string>();
  for (const row of rows) {
    if (row.keyword !== query) { drop("unexpected_keyword", "came from a different search phrase"); continue; }
    const unusable = rowDisqualification(row);
    if (unusable) { drop(unusable.code, unusable.why); continue; }
    if (seen.has(String(row.itemId))) continue;
    seen.add(String(row.itemId));
    const match = matchSeriesVolume(row.title ?? "", editions);
    if (match.kind === "drop") { drop(match.code, match.why); continue; }
    // A focus cap (lib/seriesVolumeFocus.ts) keeps long series on their early
    // volumes for now: later volumes are counted, never queued.
    if (maxVolume !== null && Number.parseFloat(String(match.edition.volume_number)) > maxVolume) {
      drop("outside_focus", `named a volume past ${maxVolume}, outside the current focus`);
      continue;
    }
    const built = buildTitleSearchOutcomeRow(row, match.edition, rules, sourceId);
    const tagged: OutcomeInsert = {
      ...built,
      original_snapshot: { provider: "apify_ebay_sold_search", search_basis: "series_language_manga", search_query: query, item: row },
      outcome_reason: "Provisional series-search lead, attached to a volume only because the title names it. Not an exact-edition match or a confirmed sale: a reviewer must check the original listing against this edition's ISBN, publisher, printing and binding, then verify the completed sale and paid price.",
    };
    const reasons = autoDismissReasons(tagged.match_assessment as { conflicts: string[] }, row.title ?? "", match.edition);
    if (reasons.length) {
      plan.toDismiss.push({ row: autoDismissedOutcomeRow(tagged, reasons, nowIso), reasons });
      continue;
    }
    plan.toInsert.push(tagged);
    const volume = String(match.edition.volume_number);
    plan.volumeByItem[String(row.itemId)] = volume;
    plan.volumes[volume] = (plan.volumes[volume] ?? 0) + 1;
  }
  return plan;
}

export function seriesSearchRunUrl(): string {
  const url = new URL("https://api.apify.com/v2/acts/oTtB3VgfuE9GtxQt2/run-sync-get-dataset-items");
  url.searchParams.set("timeout", "180");
  url.searchParams.set("maxItems", String(SERIES_SEARCH_RESULTS));
  url.searchParams.set("maxTotalChargeUsd", MAX_SERIES_SEARCH_CHARGE_USD.toFixed(2));
  url.searchParams.set("restartOnError", "false");
  url.searchParams.set("limit", String(SERIES_SEARCH_RESULTS));
  return url.toString();
}

export async function runSeriesSoldSearch(token: string, query: string, searchDays: number): Promise<ApifyEbayRow[]> {
  const response = await fetch(seriesSearchRunUrl(), {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      categoryId: "0",
      count: SERIES_SEARCH_RESULTS,
      daysToScrape: searchDays,
      ebaySite: "ebay.com",
      includeCompletedListings: false,
      itemCondition: "any",
      itemLocation: "default",
      keywords: [query],
      sortOrder: "endedRecently",
      subcategoryId: "",
      buyingFormat: "all",
    }),
  });
  if (!response.ok) throw new Error(`The series search failed (HTTP ${response.status}). Nothing was queued.`);
  const rows = (await response.json()) as unknown;
  if (!Array.isArray(rows)) throw new Error("Apify returned results that were not a list. Nothing was queued.");
  return rows.filter((row): row is ApifyEbayRow => Boolean(row) && typeof row === "object" && !Array.isArray(row)).slice(0, SERIES_SEARCH_RESULTS);
}

/** Write a plan. The upsert ignores listings RAR already holds, so a person's decision is never rewritten. */
export async function writeSeriesQueue(admin: SupabaseClient, plan: SeriesQueuePlan, reviewer: string) {
  let autoDismissed = 0;
  let queued = 0;
  let alreadyKnown = 0;
  const newVolumes = new Set<string>();
  if (plan.toDismiss.length) {
    const { data, error } = await admin.from("listing_outcomes")
      .upsert(plan.toDismiss.map((entry) => entry.row), { onConflict: "marketplace,external_id", ignoreDuplicates: true })
      .select("id,review_notes");
    if (error) throw new Error(`The auto-dismissed listings could not be recorded: ${error.message}`);
    autoDismissed = data?.length ?? 0;
    alreadyKnown += plan.toDismiss.length - autoDismissed;
    if (data?.length) {
      const nowIso = new Date().toISOString();
      const { error: auditError } = await admin.from("listing_outcome_checks").insert(data.map((outcome) => ({
        outcome_id: outcome.id,
        provider: reviewer,
        attempt_number: 0,
        http_status: null,
        listing_state: null,
        resulting_status: "inaccessible",
        detail: outcome.review_notes,
        raw_response: { decision: "wrong_edition", reviewed_by: reviewer, automatic: true, search_basis: "series_language_manga" },
        checked_at: nowIso,
      })));
      if (auditError) console.error(JSON.stringify({ event: "series_auto_dismiss_audit_unrecorded", count: data.length }));
    }
  }
  if (plan.toInsert.length) {
    const { data, error } = await admin.from("listing_outcomes")
      .upsert(plan.toInsert, { onConflict: "marketplace,external_id", ignoreDuplicates: true })
      .select("id,edition_id");
    if (error) throw new Error(`The listings could not be queued: ${error.message}`);
    queued = data?.length ?? 0;
    alreadyKnown += plan.toInsert.length - queued;
    // Volumes of the rows actually written, not of rows RAR already held.
    const volumeByEdition = new Map(plan.toInsert.map((row) => [row.edition_id as string, plan.volumeByItem[String(row.external_id)]]));
    for (const written of data ?? []) {
      const volume = volumeByEdition.get(written.edition_id as string);
      if (volume) newVolumes.add(volume);
    }
  }
  return { queued, autoDismissed, alreadyKnown, volumes: [...newVolumes].sort((a, b) => Number(a) - Number(b)) };
}
