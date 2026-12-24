type EditionDisplayFields = {
  edition_statement?: string | null;
  printing_number?: number | null;
  variant_name?: string | null;
};

const publisherAliases: Array<[RegExp, string]> = [
  [/^viz media(?: llc)?$/i, "VIZ Media"],
  [/^kodansha(?: comics)?$/i, "Kodansha"],
  [/^dark horse(?: manga| comics)?$/i, "Dark Horse Comics"],
];

export function editionDescriptor(edition: EditionDisplayFields) {
  if (edition.variant_name) return edition.variant_name;
  if (edition.printing_number) return `${ordinal(edition.printing_number)} printing`;
  if (edition.edition_statement) return edition.edition_statement;
  return "Publication record";
}

export function ordinal(value: number) {
  const finalTwo = value % 100;
  if (finalTwo >= 11 && finalTwo <= 13) return `${value}th`;
  const suffix = value % 10 === 1 ? "st" : value % 10 === 2 ? "nd" : value % 10 === 3 ? "rd" : "th";
  return `${value}${suffix}`;
}

export function publisherDisplayName(publisher: string | null | undefined) {
  if (!publisher) return "Publisher pending";
  return publisherAliases.find(([pattern]) => pattern.test(publisher))?.[1] ?? publisher;
}

// A single honest line for how documented an edition is, reused anywhere a
// catalogue card needs to say so in plain text rather than implying it.
export function evidenceStatusLabel(coverVerified: boolean, verifiedSaleCount: number) {
  const cover = coverVerified ? "Verified cover" : "Cover pending";
  const sale = verifiedSaleCount > 0 ? `${verifiedSaleCount} verified sale${verifiedSaleCount === 1 ? "" : "s"}` : "No verified sale yet";
  return `${sale} · ${cover}`;
}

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

// Publishers write the same thing many ways ("ONE PIECE 1", "Akira, Volume 3",
// "SAKAMOTO DAYS vol.2"). True when the title is only the series and volume,
// give or take a volume subtitle, so it can be written one way. Anything else
// (omnibus, box set, a different number) says which book it is and is kept.
const EDITION_WORDS = /omnibus|deluxe|collector|box|set\b|edition|colou?r|\d\s*-?\s*in\s*-?\s*1|anniversary|special|limited|exclusive/i;

function isPlainVolume(title: string, series: string, volume: string) {
  if (EDITION_WORDS.test(title.toLowerCase().replace(series.toLowerCase(), ""))) return false;
  const plain = (value: string) => value.normalize("NFKD").toLowerCase().replace(/×/g, "x").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  const [name, wanted] = [plain(series), plain(volume)];
  const number = `0*${wanted.replace(/ /g, "[ .]")}`;
  // A subtitle only counts after the volume number and a colon.
  const beforeSubtitle = title.replace(/^(.*?\d)\s*:\s.*$/, "$1");
  return plain(beforeSubtitle) === name || new RegExp(`^${name} (?:vol |volume |v )?${number}$`, "u").test(plain(beforeSubtitle));
}

/** The name used everywhere on public pages: "Series Vol. N" for an ordinary volume. */
export function englishTitle(edition: Displayable) {
  const volume = String(edition.volume_number ?? "").trim();
  if (originalTitle(edition)) return `${edition.series}${volume ? ` Vol. ${volume}` : ""}`;
  if (edition.title && edition.series && volume && isPlainVolume(edition.title, edition.series, volume)) return `${edition.series} Vol. ${volume}`;
  return edition.title;
}
