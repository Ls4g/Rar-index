import type { SupabaseClient } from "@supabase/supabase-js";
import { seriesKey } from "@/lib/editionPriceCoverage";
import { assessScoutListing, type ScoutEdition } from "@/lib/scoutIngest";
import { loadActiveScoutRules } from "@/lib/scoutRules";

// Moving an unreviewed sale finding to the RAR edition it really belongs to.
//
// RAR attaches a finding to an edition from the listing title, and sometimes
// picks the wrong one: an English copy filed under the Japanese edition, a
// neighbouring volume. A person can put it right. Moving is not verifying:
// the finding stays unreviewed and still needs its own approval against the
// new edition, and every move is written to the same audit trail as other
// human decisions. Only rows nobody has decided on can move.

export const EDITION_OPTION_COLUMNS = "id,title,series,volume_number,language,publisher,isbn_13,format,variant_name,edition_statement,printing_number,collectible_type";

export type EditionOption = {
  id: string;
  label: string;
  detail: string;
  language: string | null;
};

type EditionRow = ScoutEdition & { id: string };

export function editionOptionLabel(row: { series?: string | null; title?: string | null; volume_number?: string | number | null; language?: string | null; variant_name?: string | null }) {
  const name = row.series || row.title || "Edition";
  return [name, row.volume_number ? `Vol. ${row.volume_number}` : null, row.variant_name || null, row.language || null].filter(Boolean).join(" · ");
}

/** Every edition of a series (all languages and variants), for the picker. */
// A series and its parts are one family for moving: JoJo's English parts are
// separate series ("JoJo's Bizarre Adventure: Stardust Crusaders") while the
// Japanese tankōbon are just "JoJo's Bizarre Adventure", and a sale can belong
// to either. Family = the name before the first colon.
const seriesFamily = (value: string | null | undefined) => seriesKey(value).split(":")[0].trim();

export async function editionOptionsForSeries(admin: SupabaseClient, series: string): Promise<EditionOption[]> {
  const key = seriesKey(series);
  const family = seriesFamily(series);
  if (!key || !family) return [];
  const pattern = `${family.replace(/[\\%_]/g, (match) => `\\${match}`)}%`;
  const { data, error } = await admin.from("manga_editions").select(EDITION_OPTION_COLUMNS).ilike("series", pattern).limit(1000);
  if (error) throw new Error("The editions could not be read.");
  const volume = (value: unknown) => { const number = Number.parseFloat(String(value ?? "")); return Number.isFinite(number) ? number : Number.POSITIVE_INFINITY; };
  return ((data ?? []) as unknown as EditionRow[])
    .filter((row) => seriesFamily(row.series) === family)
    .sort((a, b) => (a.language ?? "").localeCompare(b.language ?? "")
      || Number(seriesKey(b.series) === key) - Number(seriesKey(a.series) === key)
      || (a.series ?? "").localeCompare(b.series ?? "")
      || volume(a.volume_number) - volume(b.volume_number) || (a.variant_name ?? "").localeCompare(b.variant_name ?? ""))
    .map((row) => ({
      id: row.id,
      label: editionOptionLabel(row),
      detail: [row.publisher, row.isbn_13 ? `ISBN ${row.isbn_13}` : null, row.format].filter(Boolean).join(" · "),
      language: row.language ?? null,
    }));
}

async function loadEdition(admin: SupabaseClient, id: string) {
  const { data } = await admin.from("manga_editions").select(EDITION_OPTION_COLUMNS).eq("id", id).maybeSingle();
  return (data as unknown as EditionRow | null) ?? null;
}

export type MoveResult = { ok: true; editionLabel: string } | { ok: false; error: string; httpStatus: number };

/** Move an unreviewed listing finding (listing_outcomes) to another edition. */
export async function moveOutcomeToEdition(admin: SupabaseClient, outcomeId: string, editionId: string, reviewer: string, notes: string | null): Promise<MoveResult> {
  const { data: outcome } = await admin.from("listing_outcomes")
    .select("id,edition_id,listing_title,status,reviewed_by,resulting_observation_id,check_attempts,match_assessment")
    .eq("id", outcomeId).maybeSingle();
  if (!outcome) return { ok: false, error: "That finding no longer exists.", httpStatus: 404 };
  if (outcome.resulting_observation_id) return { ok: false, error: "This finding has already produced a sale, so it cannot move.", httpStatus: 409 };
  if (outcome.reviewed_by) return { ok: false, error: `Already reviewed by ${outcome.reviewed_by}. It was not changed.`, httpStatus: 409 };
  if (outcome.edition_id === editionId) return { ok: false, error: "It is already on that edition.", httpStatus: 400 };
  const [from, to] = await Promise.all([loadEdition(admin, outcome.edition_id as string), loadEdition(admin, editionId)]);
  if (!to) return { ok: false, error: "That edition no longer exists.", httpStatus: 404 };

  // Re-score against the new edition so its real conflicts (a lot, a
  // different printing) still show. The person has said which edition this
  // copy is, so a title that is merely vague no longer blocks it.
  const rules = await loadActiveScoutRules(admin).catch(() => []);
  const rescored = assessScoutListing(to, String(outcome.listing_title ?? ""), rules);
  const assessment = {
    ...rescored,
    confidence: rescored.confidence === "insufficient" ? "partial" : rescored.confidence,
    reasons: [...rescored.reasons, `edition chosen by ${reviewer}`],
    staff_edition_choice: { by: reviewer, from_edition_id: outcome.edition_id, at: new Date().toISOString() },
  };

  const now = new Date().toISOString();
  const fromLabel = from ? editionOptionLabel(from) : "an unknown edition";
  const toLabel = editionOptionLabel(to);
  const detail = `Human ${reviewer} moved this finding from ${fromLabel} to ${toLabel}. Not a sale decision: it still needs approval.${notes ? ` Note: ${notes}` : ""}`;
  const { error: auditError } = await admin.from("listing_outcome_checks").insert({
    outcome_id: outcome.id,
    provider: "human review",
    attempt_number: outcome.check_attempts ?? 0,
    http_status: null,
    listing_state: null,
    resulting_status: outcome.status,
    detail,
    raw_response: { decision: "move_edition", from_edition_id: outcome.edition_id, to_edition_id: editionId, reviewed_by: reviewer, notes },
    checked_at: now,
  });
  if (auditError) return { ok: false, error: "The audit record could not be saved. Nothing was moved.", httpStatus: 500 };

  const { data: updated, error } = await admin.from("listing_outcomes").update({
    edition_id: editionId,
    match_assessment: assessment,
    updated_at: now,
  }).eq("id", outcome.id).eq("edition_id", outcome.edition_id).is("reviewed_by", null).is("resulting_observation_id", null)
    .select("id").maybeSingle();
  if (error || !updated) return { ok: false, error: "The finding changed while you were moving it. Refresh and try again.", httpStatus: 409 };
  return { ok: true, editionLabel: toLabel };
}

/** Move an unverified sale (price_observations still awaiting its match decision) to another edition. */
export async function moveObservationToEdition(admin: SupabaseClient, observationId: string, editionId: string, reviewer: string, notes: string | null): Promise<MoveResult> {
  const { data: observation } = await admin.from("price_observations")
    .select("id,edition_id,match_status,is_verified").eq("id", observationId).maybeSingle();
  if (!observation) return { ok: false, error: "That sale no longer exists.", httpStatus: 404 };
  if (observation.match_status !== "needs_review" || observation.is_verified) {
    return { ok: false, error: "This sale already has an edition decision, so it cannot move.", httpStatus: 409 };
  }
  if (observation.edition_id === editionId) return { ok: false, error: "It is already on that edition.", httpStatus: 400 };
  const [from, to] = await Promise.all([loadEdition(admin, observation.edition_id as string), loadEdition(admin, editionId)]);
  if (!to) return { ok: false, error: "That edition no longer exists.", httpStatus: 404 };

  const toLabel = editionOptionLabel(to);
  const detail = `Moved from ${from ? editionOptionLabel(from) : "an unknown edition"} to ${toLabel} by ${reviewer}; still awaiting its match decision.${notes ? ` Note: ${notes}` : ""}`;
  const { error: auditError } = await admin.from("price_review_decisions").insert({
    observation_id: observation.id, decision: "needs_review", decision_notes: detail, reviewed_by: reviewer,
  });
  if (auditError) return { ok: false, error: "The audit record could not be saved. Nothing was moved.", httpStatus: 500 };
  const { data: updated, error } = await admin.from("price_observations").update({ edition_id: editionId, updated_at: new Date().toISOString() })
    .eq("id", observation.id).eq("edition_id", observation.edition_id).eq("match_status", "needs_review")
    .select("id").maybeSingle();
  if (error || !updated) return { ok: false, error: "The sale changed while you were moving it. Refresh and try again.", httpStatus: 409 };
  return { ok: true, editionLabel: toLabel };
}
