import { getSupabaseAdmin } from "@/lib/supabaseAdmin";
import { readCompleteRows } from "@/lib/readCompleteRows";
import { AniListUserError, cleanAniListUsername, displayTitle, fetchAniListMangaList, matchRarSeries } from "@/lib/anilistImport";

export const maxDuration = 30;

type EditionRow = {
  id: string; title: string | null; series: string | null; volume_number: string | null; language: string | null;
  publisher: string | null; isbn_13: string | null; release_date: string | null; format: string | null;
  cover_image_url: string | null; cover_verification_status: string | null;
};

const STATUS_ORDER = ["CURRENT", "REPEATING", "COMPLETED", "PAUSED", "DROPPED", "PLANNING"];

async function collectorHash(userId: string, anilistId: number) {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`rar-anilist-demand:${userId}:${anilistId}`));
  return [...new Uint8Array(bytes)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

// Signed-in collectors only: the result is a checklist for their own shelf.
// Reads a PUBLIC AniList list by username; nothing is added to any shelf here.
export async function POST(request: Request) {
  const authHeader = request.headers.get("authorization") ?? "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : "";
  if (!token) return Response.json({ error: "Sign in to import your AniList list." }, { status: 401 });
  const admin = getSupabaseAdmin();
  const { data: userData, error: userError } = await admin.auth.getUser(token);
  if (userError || !userData.user) return Response.json({ error: "Sign in to import your AniList list." }, { status: 401 });

  let payload: { username?: unknown };
  try { payload = await request.json(); } catch { payload = {}; }
  const username = cleanAniListUsername(payload.username);
  if (!username) return Response.json({ error: "Enter your AniList username (letters and numbers only)." }, { status: 400 });

  let entries;
  try {
    entries = await fetchAniListMangaList(username);
  } catch (error) {
    if (error instanceof AniListUserError) return Response.json({ error: error.message }, { status: 400 });
    console.error("AniList list read failed", error);
    return Response.json({ error: "AniList could not be reached. Try again in a minute." }, { status: 502 });
  }
  if (!entries.length) return Response.json({ error: "That AniList list has no manga on it yet." }, { status: 400 });

  let editions: EditionRow[];
  try {
    editions = await readCompleteRows<EditionRow>("catalogue", (from, to) => admin.from("manga_editions")
      .select("id,title,series,volume_number,language,publisher,isbn_13,release_date,format,cover_image_url,cover_verification_status")
      .eq("is_verified", true).eq("record_kind", "publication").not("series", "is", null).not("isbn_13", "is", null)
      .order("id").range(from, to));
  } catch (error) {
    console.error("AniList import catalogue read failed", error);
    return Response.json({ error: "RAR could not load its catalogue. Try again shortly." }, { status: 503 });
  }

  const rarSeries = [...new Set(editions.map((edition) => edition.series as string))];
  const editionsBySeries = new Map<string, EditionRow[]>();
  for (const edition of editions) {
    const list = editionsBySeries.get(edition.series as string) ?? [];
    list.push(edition);
    editionsBySeries.set(edition.series as string, list);
  }

  const claimed = new Set<string>();
  const matched = [];
  const unmatched = [];
  const ordered = [...entries].sort((a, b) => {
    const rank = (status: string | null) => { const index = STATUS_ORDER.indexOf(status ?? ""); return index < 0 ? 99 : index; };
    return rank(a.status) - rank(b.status) || displayTitle(a).localeCompare(displayTitle(b));
  });
  for (const entry of ordered) {
    // One RAR series appears once, under the first AniList entry that names it.
    const series = matchRarSeries(entry, rarSeries).filter((name) => !claimed.has(name));
    const base = { anilistId: entry.anilistId, title: displayTitle(entry), status: entry.status, progressVolumes: entry.progressVolumes, siteUrl: entry.siteUrl };
    if (!series.length) {
      if (!matchRarSeries(entry, rarSeries).length) unmatched.push(base);
      continue;
    }
    series.forEach((name) => claimed.add(name));
    matched.push({ ...base, rarSeries: series, editions: series.flatMap((name) => editionsBySeries.get(name) ?? []) });
  }

  // Demand: what this collector reads that RAR lacks. Best effort; a failed
  // write never blocks the import.
  if (unmatched.length) {
    try {
      const now = new Date().toISOString();
      const rows = await Promise.all(unmatched.slice(0, 300).map(async (entry) => ({
        anilist_id: entry.anilistId, collector_hash: await collectorHash(userData.user.id, entry.anilistId),
        title: entry.title.slice(0, 300), anilist_url: entry.siteUrl, anilist_status: entry.status, last_seen_at: now,
      })));
      const { error } = await admin.from("anilist_import_demand").upsert(rows, { onConflict: "anilist_id,collector_hash" });
      if (error) console.error("AniList demand write failed", error.message);
    } catch (error) {
      console.error("AniList demand write failed", error);
    }
  }

  return Response.json({ username, totalEntries: entries.length, matched, unmatched });
}
