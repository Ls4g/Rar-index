// Which series lines are due a sold-listing search, and in what order.
//
// Used by the nightly series search and to label lines on /price-coverage.
// Pure: no database or network, so the rule can be tested on its own.
//
// The interval follows what the line's last search actually produced. A
// series that keeps turning up sales (One Piece, Golgo 13) is worth a weekly
// look; one with a thin market (BLAME!) is checked monthly rather than paying
// for the same handful of results every night.

export type SeriesLine = {
  /** seriesKey(): trimmed, lower-cased series name. */
  key: string;
  label: string;
  language: "English" | "Japanese";
  volumes: number;
};

export type SeriesSearchLog = {
  series_key: string;
  language: string;
  last_started_at: string;
  last_status: string;
  last_queued_count: number | null;
};

export type SeriesDue = SeriesLine & {
  lastSearchedAt: string | null;
  lastQueued: number | null;
  intervalDays: number;
  dueAt: string | null;
  isDue: boolean;
};

/** Lines smaller than this are left to a person: a single volume 1 rarely repays a $0.24 series search. */
export const MIN_VOLUMES_FOR_NIGHTLY = 3;

const DAY_MS = 86_400_000;

export function searchIntervalDays(log: Pick<SeriesSearchLog, "last_status" | "last_queued_count"> | null): number {
  if (!log) return 0;
  if (log.last_status === "failed") return 1;
  // Still running (or the process died mid-run): treat like a failure, but
  // never sooner than the 12-hour claim cooldown the database enforces.
  if (log.last_status === "running") return 1;
  const queued = log.last_queued_count ?? 0;
  if (queued >= 10) return 7;
  if (queued >= 3) return 14;
  return 30;
}

/** Group editions into searchable (series, language) lines. */
export function seriesLinesFrom(editions: Array<{ series: string | null; language: string | null }>): SeriesLine[] {
  const lines = new Map<string, { key: string; language: "English" | "Japanese"; volumes: number; spellings: Map<string, number> }>();
  for (const edition of editions) {
    const name = (edition.series ?? "").trim();
    const key = name.toLocaleLowerCase();
    const language = (edition.language ?? "").trim();
    if (!key || (language !== "English" && language !== "Japanese")) continue;
    const id = `${key}\u0000${language}`;
    const line = lines.get(id) ?? { key, language, volumes: 0, spellings: new Map<string, number>() };
    line.volumes += 1;
    line.spellings.set(name, (line.spellings.get(name) ?? 0) + 1);
    lines.set(id, line);
  }
  return [...lines.values()].map((line) => ({
    key: line.key,
    language: line.language,
    volumes: line.volumes,
    label: [...line.spellings.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0][0],
  })).sort((a, b) => a.label.localeCompare(b.label) || a.language.localeCompare(b.language));
}

export function assessSeriesLines(lines: SeriesLine[], logs: SeriesSearchLog[], now = Date.now()): SeriesDue[] {
  const byLine = new Map(logs.map((log) => [`${log.series_key}\u0000${log.language}`, log]));
  return lines.map((line) => {
    const log = byLine.get(`${line.key}\u0000${line.language}`) ?? null;
    const intervalDays = searchIntervalDays(log);
    const last = log ? Date.parse(log.last_started_at) : NaN;
    const dueMs = Number.isFinite(last) ? last + intervalDays * DAY_MS : null;
    return {
      ...line,
      lastSearchedAt: log?.last_started_at ?? null,
      lastQueued: log?.last_queued_count ?? null,
      intervalDays,
      dueAt: dueMs === null ? null : new Date(dueMs).toISOString(),
      isDue: dueMs === null || dueMs <= now,
    };
  });
}

/**
 * The lines the nightly run should search, best first: never-searched lines
 * (largest first), then the most overdue relative to their interval.
 */
export function pickDueSeries(lines: SeriesLine[], logs: SeriesSearchLog[], limit: number, now = Date.now()): SeriesDue[] {
  if (limit <= 0) return [];
  const overdue = (line: SeriesDue) => line.dueAt === null
    ? Number.POSITIVE_INFINITY
    : (now - Date.parse(line.dueAt)) / Math.max(1, line.intervalDays * DAY_MS);
  return assessSeriesLines(lines.filter((line) => line.volumes >= MIN_VOLUMES_FOR_NIGHTLY), logs, now)
    .filter((line) => line.isDue)
    .sort((a, b) => {
      const neverA = a.lastSearchedAt === null, neverB = b.lastSearchedAt === null;
      if (neverA !== neverB) return neverA ? -1 : 1;
      if (neverA) return b.volumes - a.volumes || a.label.localeCompare(b.label);
      return overdue(b) - overdue(a) || b.volumes - a.volumes || a.label.localeCompare(b.label);
    })
    .slice(0, limit);
}

/** Nightly cap from the environment: default 3 (about $0.72 a night at most); 0 switches it off; never above 10. */
export function nightlySeriesLimit(raw: string | undefined): number {
  if (raw === undefined || raw.trim() === "") return 3;
  const value = Number(raw);
  if (!Number.isFinite(value) || value < 0) return 0;
  return Math.min(10, Math.floor(value));
}
