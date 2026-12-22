// Collector gallery finishes. Each is a rendered display cabinet (see
// public/galleries) rather than a colour tint. Studio, Walnut and Museum are
// free to every collector; Vault, Lacquer and Tokyo are earned from the books on
// a shelf (or open to an account with collector_premium_access). The database
// counts, grants and enforces this (20261223_cabinet_unlocks.sql).
// Saffron and Indigo were retired on 18 Dec 2026; a stored legacy value maps
// to the closest finish so no gallery breaks.
export const GALLERY_THEMES = [
  { id: "studio", name: "Studio", description: "Charcoal cabinet, soft white light", unlockable: false },
  { id: "walnut", name: "Walnut", description: "Wood cabinet, warm light, brass plaques", unlockable: false },
  { id: "museum", name: "Museum", description: "White walls, pale oak frames", unlockable: false },
  { id: "vault", name: "Vault", description: "Brushed steel, chrome locking bolts", unlockable: true },
  { id: "lacquer", name: "Lacquer", description: "Red lacquer, gold frames, gold-dust interior", unlockable: true },
  { id: "tokyo", name: "Tokyo", description: "A neon-lit bookshop at night", unlockable: true },
] as const;

export type GalleryTheme = (typeof GALLERY_THEMES)[number]["id"];

const LEGACY_THEMES: Record<string, GalleryTheme> = { saffron: "walnut", indigo: "studio" };

export function galleryTheme(value: unknown): GalleryTheme {
  const legacy = typeof value === "string" ? LEGACY_THEMES[value] : undefined;
  return legacy ?? GALLERY_THEMES.find((option) => option.id === value)?.id ?? "studio";
}

/** The finish to show for a collector: an unlockable one falls back to Studio until it is earned. */
export function allowedGalleryTheme(value: unknown, hasPremium: boolean, unlocked: readonly string[]): GalleryTheme {
  const theme = galleryTheme(value);
  const locked = GALLERY_THEMES.some((option) => option.id === theme && option.unlockable) && !hasPremium && !unlocked.includes(theme);
  return locked ? "studio" : theme;
}

/** What my_cabinet_progress() returns for the signed-in collector. */
export type CabinetProgress = { books: number; completeSeries: number; japanese: number; japaneseFirstPrints: number; unlocked: string[] };

/** How a cabinet is earned and how far along the collector is; null for a free one. */
export function cabinetGoal(theme: GalleryTheme, progress: CabinetProgress) {
  const goal = (requirement: string, have: number, need: number, unit: string, extra = "") =>
    ({ requirement, have: Math.min(have, need), need, label: `${Math.min(have, need)} of ${need} ${unit}${extra}` });
  if (theme === "vault") return goal("Add 20 books to your shelf", progress.books, 20, "books");
  if (theme === "lacquer") return goal("Complete 3 series (every volume RAR lists, 6+ volumes)", progress.completeSeries, 3, "series");
  if (theme === "tokyo") return goal("Own 10 Japanese editions, including 1 first print", progress.japanese, 10, "Japanese editions",
    progress.japaneseFirstPrints ? " · first print ✓" : " · first print needed");
  return null;
}

/** A collector's permanent shelf number, shown as "No. 0042". */
export function collectionNumberLabel(value: unknown) {
  const number = typeof value === "number" ? value : Number(value);
  return Number.isInteger(number) && number > 0 ? `No. ${String(number).padStart(4, "0")}` : null;
}
