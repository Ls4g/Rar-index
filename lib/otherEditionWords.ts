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
