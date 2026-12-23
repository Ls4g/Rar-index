// AniList list import: turns a collector's public AniList manga list into a
// checklist of RAR series. It never decides what someone owns. AniList knows
// what a person READS (title, status, chapters), not which physical edition,
// language, publisher or printing is on their shelf, so every edition goes on
// a shelf only when the collector ticks it themselves (see lib/anilist.ts for
// the same boundary on the catalogue side).

const ENDPOINT = "https://graphql.anilist.co";

export type AniListListEntry = {
  anilistId: number;
  status: string | null;
  progressVolumes: number | null;
  titleEnglish: string | null;
  titleRomaji: string | null;
  titleNative: string | null;
  synonyms: string[];
  siteUrl: string | null;
};

export class AniListUserError extends Error {}

const LIST_QUERY = `query ($name: String) {
  MediaListCollection(userName: $name, type: MANGA) {
    lists { entries { status progressVolumes media { id countryOfOrigin format title { english romaji native } synonyms siteUrl } } }
  }
}`;

type ListPayload = {
  data?: { MediaListCollection?: { lists?: Array<{ entries?: Array<{
    status?: string | null; progressVolumes?: number | null;
    media?: { id?: number; countryOfOrigin?: string | null; format?: string | null; title?: { english?: string | null; romaji?: string | null; native?: string | null }; synonyms?: string[] | null; siteUrl?: string | null };
  }> }> } | null };
  errors?: Array<{ message?: string; status?: number }>;
};

// AniList usernames are 2-20 letters and digits.
export function cleanAniListUsername(value: unknown): string | null {
  const name = typeof value === "string" ? value.trim().replace(/^@/, "").replace(/^https?:\/\/anilist\.co\/user\//i, "").replace(/\/.*$/, "") : "";
  return /^[A-Za-z0-9]{2,20}$/.test(name) ? name : null;
}

export async function fetchAniListMangaList(username: string): Promise<AniListListEntry[]> {
  const response = await fetch(ENDPOINT, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ query: LIST_QUERY, variables: { name: username } }),
    cache: "no-store",
    signal: AbortSignal.timeout(20_000),
  });
  const payload = await response.json().catch(() => ({})) as ListPayload;
  const message = payload.errors?.[0]?.message ?? "";
  if (/private/i.test(message)) throw new AniListUserError("That AniList list is private. Make your manga list public in AniList settings, then try again.");
  if (response.status === 404 || /not found/i.test(message)) throw new AniListUserError("No AniList user has that name.");
  if (response.status === 429) throw new AniListUserError("AniList is busy right now. Try again in a minute.");
  if (!response.ok || payload.errors?.length) throw new Error(`AniList returned HTTP ${response.status}`);

  const seen = new Set<number>();
  const entries: AniListListEntry[] = [];
  for (const list of payload.data?.MediaListCollection?.lists ?? []) {
    for (const entry of list.entries ?? []) {
      const media = entry.media;
      // RAR catalogues Japanese manga only: no light novels, manhwa or manhua.
      if (!media?.id || seen.has(media.id) || media.countryOfOrigin !== "JP" || media.format === "NOVEL") continue;
      seen.add(media.id);
      entries.push({
        anilistId: media.id,
        status: entry.status ?? null,
        progressVolumes: typeof entry.progressVolumes === "number" && entry.progressVolumes > 0 ? entry.progressVolumes : null,
        titleEnglish: media.title?.english?.trim() || null,
        titleRomaji: media.title?.romaji?.trim() || null,
        titleNative: media.title?.native?.trim() || null,
        synonyms: (media.synonyms ?? []).filter((value): value is string => typeof value === "string").slice(0, 12),
        siteUrl: media.siteUrl ?? null,
      });
    }
  }
  return entries;
}

// Case, accents, punctuation and the × in "Hunter × Hunter" all ignored.
export function normaliseTitle(value: string): string {
  return value.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
    .replace(/[×✕]/g, "x").replace(/&/g, "and").replace(/[^a-z0-9]+/g, "");
}

function family(value: string): string {
  return normaliseTitle(value.split(":")[0] ?? value);
}

/**
 * Which RAR series an AniList entry is. Exact title first (English, romaji or
 * a synonym against the RAR series name); otherwise the part before a colon
 * on either side ("Demon Slayer" / "Demon Slayer: Kimetsu no Yaiba"). Never a
 * plain prefix, so "Dragon Ball Super" does not become "Dragon Ball". RAR's
 * own splits of one work ("Dragon Ball Z", "Sailor Moon StarS") come along
 * with the series they continue, for the collector to tick or ignore.
 */
export function matchRarSeries(entry: Pick<AniListListEntry, "titleEnglish" | "titleRomaji" | "synonyms">, rarSeries: string[]): string[] {
  const candidates = [entry.titleEnglish, entry.titleRomaji, ...entry.synonyms]
    .filter((value): value is string => Boolean(value) && /[A-Za-z]/.test(value as string));
  // "JoJo's Bizarre Adventure Part 3: Stardust Crusaders" is RAR's
  // "JoJo's Bizarre Adventure: Stardust Crusaders": the part number is dropped.
  const names = [...new Set(candidates.flatMap((value) => [value, value.replace(/\bpart\s*\d+\b/i, "")]).map(normaliseTitle))]
    .filter((value) => value.length >= 2);
  let matched = rarSeries.filter((series) => names.includes(normaliseTitle(series)));
  if (!matched.length) {
    const families = new Set(candidates.map(family).filter((value) => value.length >= 4));
    matched = rarSeries.filter((series) => families.has(normaliseTitle(series)) || (series.includes(":") && names.includes(family(series))));
  }
  if (!matched.length) return [];
  const extended = new Set(matched);
  for (const base of matched) {
    for (const series of rarSeries) {
      if (series.length > base.length && (series.startsWith(`${base} `) || series.startsWith(`${base}:`))) extended.add(series);
    }
  }
  return [...extended];
}

export function displayTitle(entry: Pick<AniListListEntry, "titleEnglish" | "titleRomaji" | "titleNative">): string {
  return entry.titleEnglish || entry.titleRomaji || entry.titleNative || "Untitled";
}
