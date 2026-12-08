// Which volumes the sales searches spend effort on, for now.
//
// RAR's near-term goal is prices for volumes 1-3 of every popular series, and
// a long series spreads each search thin: a One Piece sold search returns
// listings across 113 volumes, most of which nobody is pricing yet. A focus
// cap keeps a series' searches on its early volumes; listings for later
// volumes are skipped (counted, never queued) until the cap is raised.
// Keys are seriesKey() values: trimmed, lower-cased.
export const SERIES_VOLUME_FOCUS: Readonly<Record<string, number>> = {
  "one piece": 20,
};

/** Volumes 1-3 first: the daily per-edition search breaks ties in their favour. */
export const EARLY_VOLUME_MAX = 3;

export function seriesVolumeCap(seriesKey: string | null | undefined): number | null {
  return SERIES_VOLUME_FOCUS[(seriesKey ?? "").trim().toLocaleLowerCase()] ?? null;
}

export function volumeInFocus(seriesKey: string | null | undefined, volume: string | number | null | undefined): boolean {
  const cap = seriesVolumeCap(seriesKey);
  if (cap === null) return true;
  const number = Number.parseFloat(String(volume ?? ""));
  return !Number.isFinite(number) || number <= cap;
}

export function isEarlyVolume(volume: string | number | null | undefined): boolean {
  const number = Number.parseFloat(String(volume ?? ""));
  return Number.isFinite(number) && number >= 1 && number <= EARLY_VOLUME_MAX;
}
