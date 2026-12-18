// Upgrading covers that were approved before a publisher source existed.
//
// The normal cover queue only holds editions without a verified cover, so an
// edition whose Open Library or Google Books cover was approved in October was
// never asked again when VIZ, Dark Horse, Yen Press, Shueisha and the rest were
// added. By 18 Dec 2026 that was about 170 editions whose publisher now has its
// own, usually larger, image.
//
// An upgrade scan asks every source once, keeps only images from a source other
// than the one the edition already uses, and leaves the decision to a person:
// the current cover stays public until someone chooses a replacement.

/** Sources whose approved covers are worth re-checking against the publisher. */
export const UPGRADEABLE_COVER_SOURCES = ["Open Library", "OL", "Google Books"] as const;

/** Never suggested as an upgrade: these are what the editions already have. */
const NOT_AN_UPGRADE = new Set(["Open Library", "OL", "Google Books"]);

/** Due when never scanned since the current set of cover sources existed. */
export function isCoverUpgradeDue(lastScanAt: string | null | undefined, providersChangedAt: string) {
  const scanned = Date.parse(lastScanAt ?? "");
  return !Number.isFinite(scanned) || scanned < Date.parse(providersChangedAt);
}

export function isCoverUpgradeCandidate(candidate: { sourceName: string; coverImageUrl: string }, currentCoverUrl: string | null) {
  return !NOT_AN_UPGRADE.has(candidate.sourceName) && candidate.coverImageUrl !== currentCoverUrl;
}
