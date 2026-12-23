// VIZ's English One Piece volumes were also sold with a gold-foil cover, under
// the same ISBN. Sellers offer foil runs of volumes 1 to 61, so the choice is
// offered on those; it is the collector's own statement about their copy.
const LAST_FOIL_VOLUME = 61;

export function canBeGoldFoil(edition: { series?: string | null; language?: string | null; volume_number?: string | null; edition_statement?: string | null; publisher?: string | null }) {
  const volume = Number(edition.volume_number);
  return edition.series?.trim().toLowerCase() === "one piece" && edition.language === "English"
    && Number.isInteger(volume) && volume >= 1 && volume <= LAST_FOIL_VOLUME
    && !/omnibus|\bin[\s-]*1\b|box/i.test(edition.edition_statement ?? "");
}
