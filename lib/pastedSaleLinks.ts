// Pasted eBay links -> the RAR edition each one is for, with no edition
// chosen beforehand. Pure: decides, writes nothing.
//
// The answer is only ever a *lead*: the listing still gets eBay's own check
// and a person's decision in Fast review, where a wrong guess is one move
// away. So this prefers a reasonable single guess over refusing, and says
// plainly when it could not guess at all.

import { normaliseIsbnKey, type IntakeEdition } from "./apifyListingIntake.ts";
import { matchSeriesVolume } from "./seriesSoldSearch.ts";
import { titleNamesSeries } from "./otherEditionWords.ts";

export type PastedListing = { title: string; itemSpecifics: Array<{ name: string; values: string[] }> };
export type PastedMatch =
  | { kind: "edition"; edition: IntakeEdition; how: "isbn" | "title" }
  | { kind: "none"; why: string };

const CJK = /[぀-ヿ一-鿿]/;

function isbn10to13(isbn10: string) {
  const core = `978${isbn10.slice(0, 9)}`;
  const sum = [...core].reduce((total, digit, index) => total + Number(digit) * (index % 2 ? 3 : 1), 0);
  return `${core}${(10 - (sum % 10)) % 10}`;
}

/** Every ISBN eBay's item specifics list, as ISBN-13. */
export function listingIsbns(listing: PastedListing): string[] {
  const found = new Set<string>();
  for (const spec of listing.itemSpecifics) {
    if (!/isbn|ean/i.test(spec.name)) continue;
    for (const value of spec.values) {
      const key = normaliseIsbnKey(value);
      if (/^97[89]\d{10}$/.test(key)) found.add(key);
      else if (/^\d{9}[\dX]$/.test(key)) found.add(isbn10to13(key));
    }
  }
  return [...found];
}

/** Which language line the listing is for, when the listing says. */
export function listingLanguage(listing: PastedListing): "English" | "Japanese" | null {
  const spec = listing.itemSpecifics.find((entry) => /^language$/i.test(entry.name.trim()))?.values.join(" ") ?? "";
  if (/japanese|日本語/i.test(spec)) return "Japanese";
  if (/english/i.test(spec)) return "English";
  if (listingIsbns(listing).some((isbn) => isbn.startsWith("9784"))) return "Japanese";
  if (CJK.test(listing.title)) return "Japanese";
  // English listings often say "Japanese manga", so "Japan"/"JP" counts only
  // when the title does not also say English.
  if (/\benglish\b/i.test(listing.title)) return "English";
  if (/\b(?:japanese (?:version|edition|language|ver)|in japanese|japan(?:ese)? import|jp ver|japan comic|from japan)\b/i.test(listing.title)) return "Japanese";
  return null;
}

const strip = (text: string) => text.replace(/[（(][^）)]*[）)]/g, " ").replace(/[\s.,:;!?・\-–—]+/g, "").replace(/\d+|vol|巻ノ?|第|巻/gi, "").toLowerCase();

/** The series lines (series + language) this title names, longest name first. */
function seriesLinesNamed(title: string, editions: IntakeEdition[]) {
  const lines = new Map<string, IntakeEdition[]>();
  for (const edition of editions) {
    if (!edition.series || edition.collectible_type === "zasshi") continue;
    const key = `${edition.series.trim().toLowerCase()}|${edition.language ?? ""}`;
    lines.set(key, [...(lines.get(key) ?? []), edition]);
  }
  const named: Array<{ series: string; language: string | null; editions: IntakeEdition[] }> = [];
  const titleKey = strip(title);
  for (const group of lines.values()) {
    const series = group[0].series as string;
    // A Japanese-script listing is matched on the Japanese edition titles
    // themselves (titleNamesSeries treats any such title as a match).
    const hit = CJK.test(title)
      ? group.some((edition) => { const base = strip(edition.title ?? ""); return base.length >= 2 && titleKey.includes(base); })
      : titleNamesSeries(title, series);
    if (hit) named.push({ series, language: group[0].language ?? null, editions: group });
  }
  return named.sort((a, b) => b.series.length - a.series.length);
}

// Lazy titles skip "Vol": "FAIRY TAIL 1", "Spy x Family 3 manga". Only used
// for pasted links (a person still checks each one in Fast review): the
// number must come straight after the series name, and a range, lot or
// set never counts.
const LOT_WORDS = /\b(?:set|lot|bundle|collection|complete|box\s*set|volumes)\b/i;
const escapeRe = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
export function bareVolumeAfterSeries(title: string, series: string): string | null {
  if (LOT_WORDS.test(title)) return null;
  const words = series.trim().split(/\s+/).map((word) => (/^[x×]$/i.test(word) ? "[x×]" : escapeRe(word)));
  const pattern = new RegExp(`${words.join("[\\s:,\\-–]*")}[\\s:,\\-–#]*(\\d{1,3})(?![\\d.])(?!\\s*(?:[-–&,/+~]|to\\b|and\\b)\\s*\\d)(?!\\s+\\d{1,2}\\b)`, "i");
  const match = title.match(pattern);
  return match ? String(Number(match[1])) : null;
}

export function identifyPastedListing(listing: PastedListing, editions: IntakeEdition[]): PastedMatch {
  // 1. eBay's own ISBN, when RAR catalogues it.
  for (const isbn of listingIsbns(listing)) {
    const hits = editions.filter((edition) => normaliseIsbnKey(edition.isbn_13) === isbn);
    if (hits.length === 1) return { kind: "edition", edition: hits[0], how: "isbn" };
    if (hits.length > 1) {
      const byVolume = matchSeriesVolume(listing.title, hits);
      return { kind: "edition", edition: byVolume.kind === "volume" ? byVolume.edition : hits[0], how: "isbn" };
    }
  }
  // 2. Series named in the title, then its volume.
  const named = seriesLinesNamed(listing.title, editions);
  if (!named.length) return { kind: "none", why: "the title doesn't name a series RAR catalogues" };
  const language = listingLanguage(listing);
  const longest = named[0].series.length;
  const sameSeries = named.filter((line) => line.series.length === longest || line.series === named[0].series);
  const lines = language ? sameSeries.filter((line) => line.language === language) : sameSeries;
  // No language stated: English is the default line when RAR has both.
  const ordered = (lines.length ? lines : sameSeries).sort((a, b) => Number(b.language === "English") - Number(a.language === "English"));
  for (const line of ordered) {
    const match = matchSeriesVolume(listing.title, line.editions);
    if (match.kind === "volume") return { kind: "edition", edition: match.edition, how: "title" };
    if (match.code === "several_editions") {
      // Two editions of that volume (e.g. two publishers): take the first;
      // the reviewer moves it if it is the other one.
      const first = line.editions.find((edition) => matchSeriesVolume(listing.title, [edition]).kind === "volume");
      if (first) return { kind: "edition", edition: first, how: "title" };
    }
  }
  for (const line of ordered) {
    const volume = bareVolumeAfterSeries(listing.title, line.series);
    if (!volume) continue;
    const hit = line.editions.find((edition) => String(Number(edition.volume_number)) === volume);
    if (hit) return { kind: "edition", edition: hit, how: "title" };
  }
  return { kind: "none", why: `it names ${named[0].series}, but not a volume RAR catalogues` };
}
