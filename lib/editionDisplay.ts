// Japanese editions are catalogued under their Japanese title (e.g.
// "進撃の巨人（５）"), which most RAR readers can't read. On public pages the
// heading uses the English series name and volume instead, the edition is
// marked JP, and the Japanese title is kept underneath where there is room.

const JAPANESE_SCRIPT = /[぀-ヿ㐀-鿿]/;

type Displayable = { title: string | null; series: string | null; volume_number?: string | number | null; language?: string | null };

export function isJapaneseEdition(edition: Pick<Displayable, "language">) {
  return edition.language === "Japanese";
}

/** The Japanese-script title, when the heading shows an English one instead. */
export function originalTitle(edition: Displayable) {
  return edition.title && JAPANESE_SCRIPT.test(edition.title) && edition.series && !JAPANESE_SCRIPT.test(edition.series) ? edition.title : null;
}

export function englishTitle(edition: Displayable) {
  if (!originalTitle(edition)) return edition.title;
  const volume = String(edition.volume_number ?? "").trim();
  return `${edition.series}${volume ? ` Vol. ${volume}` : ""}`;
}
