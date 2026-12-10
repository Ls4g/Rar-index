// Words that name a different edition of the same volume. Gold-foil and
// variant covers usually share the standard edition's ISBN, so neither the
// ISBN nor the volume number can tell them apart: only these words can. A
// listing using one is never one-tap approvable for an edition that is not
// itself that variant. It goes to a person as Unsure instead.
// "Hardcover" is deliberately absent: VIZ's standard JoJo and Fist of the
// North Star singles are hardcovers, and most RAR editions do not record a
// binding, so the word cannot tell editions apart here.
const OTHER_EDITION_WORDS: Array<{ label: string; pattern: RegExp }> = [
  { label: "foil cover", pattern: /\bfoil\b/i },
  { label: "variant or exclusive cover", pattern: /\bvariant\b|\balt(?:ernate)?\.?\s*cover\b|\bexclusive\b/i },
  { label: "limited or special edition", pattern: /\blimited\s*ed(?:ition|\.)?\b|\bspecial\s*ed(?:ition|\.)?\b/i },
  { label: "Master Edition", pattern: /\bmaster\s*edition\b/i },
  { label: "deluxe or collector's edition", pattern: /\bdeluxe\b|\bcollector'?s?\s*ed(?:ition|\.)?\b|\bperfect\s*edition\b|\bkanzenban\b|\bcolossal\b|\bfull\s*colou?r\s*edition\b/i },
  { label: "omnibus", pattern: /\bomnibus\b|\b\d\s*-?\s*in\s*-?\s*(?:1|one)\b|\bviz\s*big\b|\bvizbig\b/i },
  { label: "box set", pattern: /\bbox(?:ed)?\s*set\b/i },
];

const JAPANESE_MARKERS = /\bjapanese\b|\bjapan\b|\bjpn?\b|\bobi\b|\bshueisha\b|\bshogakukan\b|[\u3040-\u30ff\u4e00-\u9fff]/i;

/** Whether the listing itself (title or eBay's Language specific) says the copy is Japanese. */
export function saysJapanese(titles: Array<string | null | undefined>, itemSpecifics: Array<{ name: string; values: string[] }> = []) {
  if (titles.some((value) => value && JAPANESE_MARKERS.test(value))) return true;
  return itemSpecifics.some((specific) => /^language$/i.test(specific.name.trim()) && specific.values.some((value) => /japanese/i.test(value)));
}

/** The other-edition words a listing uses that the RAR edition does not. */
export function otherEditionWords(listingTitles: Array<string | null | undefined>, editionText: string | null | undefined): string[] {
  const listing = listingTitles.filter(Boolean).join(" \n ");
  const edition = editionText ?? "";
  return OTHER_EDITION_WORDS
    .filter(({ pattern }) => pattern.test(listing) && !pattern.test(edition))
    .map(({ label }) => label);
}

// JoJo's English volumes restart at 1 in every Part, so "Part 4 Vol 3" is not
// "Volume 3". RAR's unlabelled English JoJo line is VIZ's 2005 paperback run
// (ISBN 9781591167549 for Vol. 1), which is Part 3, Stardust Crusaders.
const JOJO_PARTS: Array<[number, RegExp]> = [
  [1, /\bphantom\s*blood\b/i],
  [2, /\bbattle\s*tendency\b/i],
  [3, /\bstardust\s*crusaders\b/i],
  [4, /\bdiamond\s*is\s*unbreakable\b/i],
  [5, /\bgolden\s*wind\b|\bvento\s*aureo\b/i],
  [6, /\bstone\s*ocean\b/i],
  [7, /\bsteel\s*ball\s*run\b/i],
  [8, /\bjojolion\b/i],
  [9, /\bjojolands\b/i],
];
const JOJO_UNLABELLED_ENGLISH_PART = 3;

export function jojoPart(text: string): number | null {
  const numbered = /\bpart\s*(\d)\b/i.exec(text);
  if (numbered) return Number(numbered[1]);
  return JOJO_PARTS.find(([, pattern]) => pattern.test(text))?.[0] ?? null;
}

/** An English JoJo listing that names a different Part than the RAR edition. */
export function isOtherJojoPart(
  listingTitle: string | null | undefined,
  edition: { series?: string | null; language?: string | null; title?: string | null; variant_name?: string | null; edition_statement?: string | null },
): boolean {
  if (!/jojo/i.test(edition.series ?? "") || (edition.language ?? "").trim().toLowerCase() !== "english") return false;
  const listingPart = jojoPart(listingTitle ?? "");
  if (listingPart === null) return false;
  const editionText = [edition.title, edition.variant_name, edition.edition_statement].filter(Boolean).join(" ");
  return listingPart !== (jojoPart(editionText) ?? JOJO_UNLABELLED_ENGLISH_PART);
}

// Trading-card listings that borrow a manga's name and "Vol. 3" from the card
// set (Bandai's Union Arena "Bleach Vol. 3", Weiss Schwarz "Attack on Titan
// Vol. 2"). Checked on 9 Dec 2026 against every listing RAR holds: no verified
// sale matches, and manga sold "with bonus card" does not either.
const TRADING_CARD = /\b(?:tcg|ccg|union\s*arena|weiss\s*schwarz|booster\s*(?:box|packs?)|trading\s*cards?|card\s*game)\b|\bcard\s*#|\b[A-Z]{2,4}\d{0,2}[A-Z]{0,2}\/[A-Z]{2,4}-\d{1,2}-\d{3}\b/i;
// One Piece Card Game singles (CompSniper trial, 10 Dec 2026): set codes like
// OP06-119 / EB05-010 / PRB02, and card-only words. None of the 400 verified
// sales matches.
const CARD_GAME_SINGLE = /\b(?:OP|EB|ST|PRB)\d{2}(?:-\d{3})?\b|\balt(?:ernate)?\.?\s*art\b|\bsuper\s*leader\b|\bsecret\s*rare\b|\bparallel\b|\bbooster\b/i;

export function isTradingCardListing(title: string | null | undefined): boolean {
  return TRADING_CARD.test(title ?? "") || CARD_GAME_SINGLE.test(title ?? "");
}

// Does a listing title name the series at all? (CompSniper trial, 10 Dec
// 2026: an "Akira Vol 3" search returned Fullmetal Alchemist, Ghost Hunt and
// Zelda books, which RAR then offered for review.) Compared with spaces and
// punctuation removed, so "HUNTERxHUNTER" and "Rent A Girlfriend" match. A
// series also matches by the part before a colon ("Demon Slayer"), without a
// leading "The", or by a known other name. Titles written in Japanese script
// are not judged. Checked against all 400 verified sales: the only misses
// were "Grappler Baki", now an alias.
const SERIES_ALIASES: Record<string, string[]> = {
  "baki the grappler": ["grappler baki", "baki"],
  "attack on titan": ["shingeki no kyojin"],
  "my hero academia": ["boku no hero academia"],
  "demon slayer: kimetsu no yaiba": ["kimetsu no yaiba"],
  "jojo's bizarre adventure": ["jojo"],
  "rurouni kenshin": ["samurai x"],
  "fist of the north star": ["hokuto no ken"],
  "toilet-bound hanako-kun": ["hanako-kun", "hanako kun", "jibaku shounen"],
  "welcome to demon school! iruma-kun": ["iruma-kun", "iruma kun"],
  "that time i got reincarnated as a slime": ["reincarnated as a slime", "tensura"],
  "the apothecary diaries": ["kusuriya"],
  "great teacher onizuka": ["gto"],
  "spy x family": ["spy family"],
  "the seven deadly sins": ["nanatsu no taizai"],
  "weekly shonen jump": ["shonen jump", "jump"],
  "kosaku shima": ["shima kosaku"],
};
const squash = (text: string) => text.toLowerCase().replace(/×/g, "x").replace(/[^a-z0-9]+/g, "");
const JAPANESE_SCRIPT = /[\u3040-\u30ff\u4e00-\u9fff]/;

export function titleNamesSeries(title: string, series: string | null | undefined): boolean {
  const name = (series ?? "").trim();
  if (!name || JAPANESE_SCRIPT.test(title)) return true;
  const haystack = squash(title);
  const lower = name.toLowerCase();
  const forms = [name, name.split(":")[0], name.replace(/^the\s+/i, ""), ...(SERIES_ALIASES[lower] ?? [])]
    .map(squash).filter((form) => form.length >= 2);
  return forms.some((form) => haystack.includes(form));
}
