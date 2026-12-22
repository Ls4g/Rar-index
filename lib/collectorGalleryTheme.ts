// Collector gallery finishes. Each is a rendered display cabinet (see
// public/galleries) rather than a colour tint. Studio, Walnut and Museum are
// free to every collector; Vault, Lacquer and Tokyo are unlockable, and for
// now "unlocked" means the account has collector_premium_access. The database
// enforces the same split (20261222_gallery_free_and_unlockable_themes.sql).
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

/** The finish to show for a collector: an unlockable one falls back to Studio without access. */
export function allowedGalleryTheme(value: unknown, hasUnlocked: boolean): GalleryTheme {
  const theme = galleryTheme(value);
  return !hasUnlocked && GALLERY_THEMES.some((option) => option.id === theme && option.unlockable) ? "studio" : theme;
}

/** A collector's permanent shelf number, shown as "No. 0042". */
export function collectionNumberLabel(value: unknown) {
  const number = typeof value === "number" ? value : Number(value);
  return Number.isInteger(number) && number > 0 ? `No. ${String(number).padStart(4, "0")}` : null;
}
