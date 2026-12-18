// Premium gallery finishes. Each is a setting rather than a tint: Walnut is a
// dark wood cabinet with warm light and brass plaques; Museum is white walls,
// framed books and exhibition captions. Saffron and Indigo (colour tints of
// Studio) were retired on 18 Dec 2026; a stored legacy value maps to the
// closest finish so no gallery breaks.
export const GALLERY_THEMES = [
  { id: "studio", name: "Studio", description: "RAR's original dark gallery" },
  { id: "walnut", name: "Walnut", description: "Wood cabinet, warm light, brass plaques" },
  { id: "museum", name: "Museum", description: "White walls, framed books, exhibition captions" },
] as const;

export type GalleryTheme = (typeof GALLERY_THEMES)[number]["id"];

const LEGACY_THEMES: Record<string, GalleryTheme> = { saffron: "walnut", indigo: "studio" };

export function galleryTheme(value: unknown): GalleryTheme {
  const legacy = typeof value === "string" ? LEGACY_THEMES[value] : undefined;
  return legacy ?? GALLERY_THEMES.find((option) => option.id === value)?.id ?? "studio";
}

/** A collector's permanent shelf number, shown as "No. 0042". */
export function collectionNumberLabel(value: unknown) {
  const number = typeof value === "number" ? value : Number(value);
  return Number.isInteger(number) && number > 0 ? `No. ${String(number).padStart(4, "0")}` : null;
}
