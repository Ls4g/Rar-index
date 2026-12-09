import { isOtherJojoPart, isTradingCardListing, otherEditionWords } from "./otherEditionWords.ts";
// Titles like "Hunter × Hunter" use the multiplication sign, while listings
// type the letter x. Without folding the lookalikes first, the catalogue
// side normalises to "hunterhunter" and the listing side to "hunterxhunter"
// -- they never match, and every listing for that series is silently ruled
// out. Mirrors the same fix in lib/editionMatch.ts.
const CROSS_CHARACTERS = /[×✕✖⨯╳]/g;

export function normaliseListingText(value: string | null | undefined) {
  return (value ?? "").toLocaleLowerCase().replace(CROSS_CHARACTERS, "x").replace(/[^a-z0-9]/g, "");
}

function listingIdentity(value: { external_id?: string | null; source_listing_url?: string | null }) {
  if (value.external_id?.trim()) return `external:${value.external_id.trim()}`;
  if (!value.source_listing_url) return null;
  try {
    const url = new URL(value.source_listing_url);
    const itemId = url.pathname.match(/\/itm\/(?:[^/]+\/)?(\d+)/)?.[1];
    return itemId ? `ebay:${itemId}` : `url:${url.origin}${url.pathname}`;
  } catch {
    return `url:${value.source_listing_url.split("?")[0]}`;
  }
}

/**
 * The link RAR shows for a marketplace listing.
 *
 * Stored eBay URLs keep whatever the search returned: the keywords RAR
 * searched with (_skw), eBay's own tracking hash and, on promoted results, a
 * long opaque amdata token. None of it is needed to open the listing, and it
 * publishes RAR's search terms on every outbound link. An eBay item link is
 * cut back to its item id; any other URL is returned untouched.
 */
export function publicListingUrl(value: string) {
  try {
    const url = new URL(value);
    if (!/(^|\.)ebay\.[a-z.]+$/i.test(url.hostname)) return value;
    const itemId = url.pathname.match(/\/itm\/(?:[^/]+\/)?(\d+)/)?.[1];
    return itemId ? `${url.origin}/itm/${itemId}` : value;
  } catch {
    return value;
  }
}

/** One marketplace listing may be found by several profiles in a print family. */
export function dedupeLiveListings<T extends { external_id?: string | null; source_listing_url?: string | null }>(listings: T[]) {
  const seen = new Set<string>();
  return listings.filter((listing, index) => {
    const key = listingIdentity(listing) ?? `row:${index}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

// A record with no separate series and a volume baked into its title
// ("ONE PIECE 1") would otherwise demand listings contain "onepiece1".
// Drop the trailing volume token, but only when it is this edition's own
// volume, so titles that genuinely end in a number are untouched.
export function seriesSearchName(edition: { series?: string | null; title?: string | null; volume_number?: string | number | null }) {
  if (edition.series) return edition.series;
  const title = (edition.title ?? "").trim();
  const volume = edition.volume_number === null || edition.volume_number === undefined ? "" : String(edition.volume_number).trim();
  if (!title || !volume) return title;
  const escaped = volume.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const stripped = title.replace(new RegExp(`[,\\s]*(?:vol(?:ume)?\\.?\\s*)?#?\\s*${escaped}\\s*$`, "i"), "").trim();
  return stripped.length >= 3 ? stripped : title;
}

// The numeric-range half also accepts "&"/"and"/"," between two volume
// numbers ("Volume 1 & 2", "Vol 1, 2, 3") — just as unambiguous a lot/set
// signal as an explicit dash range, and a real, observed listing pattern.
const MULTI_VOLUME_WORDS = /(?:\b(?:vol(?:ume)?\.?|book|part)|#)\s*\d+\s*(?:-|–|to|&|and|,)\s*\d+\b|\b(?:set|lot|collection|box\s*set|complete)\b/i;
const SEVERAL_BOOKS = /\b(?:[2-9]|[1-9]\d)\s*books\b/i;

// Volume lists the range pattern above misses, all from lots staff dismissed
// in autumn 2026: "Vol. 5 6 22 23 24 & 29", "Vol 10 11 12", "# 1 2 3",
// "Vol.1.3.4.5", "Vol.1 ＋2". A list needs two different numbers, so the
// common "Vol 1 #1" (one volume, said twice) is not a lot. Numbers separated
// only by spaces need three of them, so "Vol 1 100% authentic" is not either.
// Ordinals ("Vol. 1 2nd print") and years ("Vol 1 2016") never count.
const VOLUME_LIST_START = /(?:\bvol(?:ume)?s?\.?|\bbooks?|#)\s*(?=\d)/gi;
const LIST_NUMBER = /^(\d{1,3})(?!\d|\s*(?:st|nd|rd|th)\b|%)/i;
const LIST_SEPARATOR = /^(\s*(?:[,.&+＋/–-]|\band\b|\bto\b)\s*|\s+)(?:#\s*)?/i;

function listsSeveralVolumes(title: string) {
  if (SEVERAL_BOOKS.test(title)) return true;
  for (const start of title.matchAll(VOLUME_LIST_START)) {
    let rest = title.slice((start.index ?? 0) + start[0].length);
    const numbers: number[] = [];
    let punctuated = false;
    let first = LIST_NUMBER.exec(rest);
    while (first) {
      numbers.push(Number(first[1]));
      rest = rest.slice(first[0].length);
      const separator = LIST_SEPARATOR.exec(rest);
      if (!separator) break;
      const next = LIST_NUMBER.exec(rest.slice(separator[0].length));
      if (!next) break;
      if (separator[1].trim()) punctuated = true;
      rest = rest.slice(separator[0].length);
      first = next;
    }
    const distinct = new Set(numbers).size;
    if (distinct >= 2 && (punctuated || numbers.length >= 3)) return true;
  }
  return false;
}

// A different kind of book that happens to share the series and volume
// number: an omnibus or 3-in-1 (VIZBIG included), a deluxe or kanzenban
// (完全版) edition, an anniversary edition. Matched against the edition's own
// text, so an edition that IS the omnibus or deluxe one is not affected.
// Owner's rule, 16 Nov 2026: these are not leads for a single-volume record.
const EDITION_TYPES: { label: string; pattern: RegExp }[] = [
  { label: "an omnibus or multi-in-one edition", pattern: /\bomnibus\b|\b[2-4]\s*-?\s*in\s*-?\s*(?:1|one)\b|\b(?:two|three|four)\s*-?\s*in\s*-?\s*one\b|\bvizbig\b|\bviz\s+big\b/i },
  { label: "a deluxe edition", pattern: /\bdeluxe?\b/i },
  { label: "a kanzenban (perfect) edition", pattern: /完全版|\bkanzenban\b|\bperfect\s+edition\b/i },
  { label: "an anniversary edition", pattern: /\b\d{1,3}(?:st|nd|rd|th)?\s+anniversary\b|\banniversary\s+edition\b/i },
];

export function listingEditionTypeConflict(listingTitle: string, editionText: string) {
  for (const type of EDITION_TYPES) {
    if (type.pattern.test(listingTitle) && !type.pattern.test(editionText)) return type.label;
  }
  return null;
}

// "Part N" is ambiguous. Some listings use it as the volume ("Akira Part 1"),
// but in series such as JoJo's Bizarre Adventure it names a story arc and sits
// beside the real volume ("Part 5 Vol. 1"). Read as a volume, that title
// matched a Vol. 5 profile and five Part 5 books were shown publicly against
// the 2006 Vol. 5 edition. So an explicit volume token (Vol., Book, #, 巻)
// always wins, and "Part N" is only read as the volume when the title names
// no other.
const EXPLICIT_VOLUME_TOKEN = /\b(?:vol(?:ume)?\.?|book)\s*\d+\b|#\s*\d+\b|\b\d+\s*(?:巻|kan\b)/i;

export function hasMatchingVolume(listingTitle: string, volumeNumber: string | number | null) {
  if (!volumeNumber) return true;
  const rawVolume = String(volumeNumber).trim();
  const numericVolume = /^\d+$/.test(rawVolume) ? String(Number(rawVolume)) : null;
  const volume = (numericVolume ? `0*${numericVolume}` : rawVolume.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  const exactVolume = new RegExp(`\\b(?:vol(?:ume)?\\.?|book)\\s*${volume}\\b|#\\s*${volume}\\b|\\b${volume}\\s*(?:巻|kan)`, "i");
  const partAsVolume = new RegExp(`\\bpart\\s*${volume}\\b`, "i");
  const named = exactVolume.test(listingTitle)
    || (!EXPLICIT_VOLUME_TOKEN.test(listingTitle) && partAsVolume.test(listingTitle));
  return named && !MULTI_VOLUME_WORDS.test(listingTitle);
}

// A listing whose title describes several volumes together (a "set", "lot",
// numeric range, or "complete series") is never a single copy of one exact
// edition, regardless of what else it says. Scout profiles are scoped to one
// specific volume, so this alone is enough to rule a lot/set listing out —
// no ISBN or publisher reading required.
// editionText (the edition's own title, format and statements) switches on the
// wider volume-list check. It is skipped when the edition is itself an
// omnibus: "Omnibus Vol. 1 (includes vols. 1, 2 & 3)" describes that one book.
export function listingIsMultiVolumeLot(listingTitle: string, volumeNumber: string | number | null, editionText?: string) {
  if (!volumeNumber) return false;
  if (MULTI_VOLUME_WORDS.test(listingTitle)) return true;
  if (editionText === undefined || EDITION_TYPES[0].pattern.test(editionText)) return false;
  return listsSeveralVolumes(listingTitle);
}

// A title naming one specific volume other than the target's — "Vol 8" on a
// Vol. 1 profile — is a plain, confident mismatch, distinct from a lot/set
// (already handled above) or a listing that names no volume at all. Returns
// the other volume number found (for feeding a match assessment) or null.
export function listingNamesOtherVolume(listingTitle: string, volumeNumber: string | number | null): string | null {
  if (!volumeNumber) return null;
  // An explicit volume token outranks "Part N" (see EXPLICIT_VOLUME_TOKEN):
  // "Part 5 Vol. 1" names volume 1, and "Part 3 Vol. 5" names volume 5.
  const match = listingTitle.match(/\b(?:vol(?:ume)?\.?|book)\s*(\d+)\b/i)
    ?? listingTitle.match(/\bpart\s*(\d+)\b/i);
  if (match && Number(match[1]) !== Number(volumeNumber)) return match[1];
  return null;
}

export type PlausibilityListing = { listing_title: string | null };
export type PlausibilityEdition = {
  title: string | null;
  series: string | null;
  volume_number: string | number | null;
  publisher?: string | null;
  format?: string | null;
  variant_name?: string | null;
  edition_statement?: string | null;
  isbn_13?: string | null;
  language?: string | null;
};

// Publishers commonly seen in manga/comics eBay listings, including ones
// that never appear in RAR's own catalogue. A listing naming one of these
// that isn't this edition's own publisher is a confident mismatch (e.g. a
// Dark Horse or Epic Comics "Akira" listing on a Kodansha edition's page).
const KNOWN_PUBLISHERS: Record<string, string[]> = {
  "viz media": ["viz media", "viz"],
  kodansha: ["kodansha"],
  "dark horse comics": ["dark horse"],
  shueisha: ["shueisha"],
  "epic comics": ["epic comics"],
  marvel: ["marvel"],
  "graphitti designs": ["graphitti"],
  "yen press": ["yen press"],
  "seven seas": ["seven seas entertainment", "seven seas"],
  "vertical comics": ["vertical comics", "vertical inc"],
  tokyopop: ["tokyopop"],
  "del rey": ["del rey"],
  "udon entertainment": ["udon"],
  "one peace books": ["one peace"],
  denpa: ["denpa"],
};

function mentionedPublisherKeys(text: string) {
  const normalized = text.toLocaleLowerCase();
  return Object.entries(KNOWN_PUBLISHERS)
    .filter(([, tokens]) => tokens.some((token) => normalized.includes(token)))
    .map(([key]) => key);
}

/**
 * The publisher family a name belongs to ("Kodansha", "Kodansha USA" and
 * "Kodansha Comics" are all "kodansha"), or null when RAR does not know it.
 */
export function publisherFamilyKey(publisher: string | null | undefined) {
  return editionPublisherKey(publisher);
}

function editionPublisherKey(publisher: string | null | undefined) {
  if (!publisher) return null;
  const normalized = publisher.toLocaleLowerCase();
  return Object.entries(KNOWN_PUBLISHERS).find(([key, tokens]) => normalized.includes(key) || tokens.some((token) => normalized.includes(token)))?.[0] ?? null;
}

function listingIsbn(text: string) {
  const compact = text.replace(/[\s-]/g, "");
  return compact.match(/97[89]\d{10}/)?.[0] ?? null;
}

const HARDCOVER_WORDS = /\b(hardcover|hardback|cased|hard\s*cover)\b/i;
const PAPERBACK_WORDS = /\b(paperback|softcover|soft\s*cover|trade\s*paperback|tank[oō]bon)\b/i;

// A best-effort read of binding/format straight out of listing text, for
// feeding a match assessment a real (if imprecise) signal instead of
// nothing. Only ever used as a conflict check against the edition's own
// recorded format — never treated as confirming a format on its own.
export function detectFormatWord(text: string): "hardcover" | "paperback" | null {
  if (HARDCOVER_WORDS.test(text)) return "hardcover";
  if (PAPERBACK_WORDS.test(text)) return "paperback";
  return null;
}

function formatContradicts(text: string, editionFormat: string | null | undefined) {
  if (!editionFormat) return false;
  const normalized = editionFormat.toLocaleLowerCase();
  if ((normalized.includes("paper") || normalized.includes("soft") || normalized.includes("tank")) && HARDCOVER_WORDS.test(text)) return true;
  if (normalized.includes("hard") && PAPERBACK_WORDS.test(text)) return true;
  return false;
}

// A Scout profile casts a deliberately broad net across a whole series and
// volume — that alone is not enough to show a listing as a public buying
// opportunity, since different real-world editions (different publisher,
// printing, or binding) can share the same series and volume number. RAR's
// evidence-first principle applies here too: an ISBN in the listing must
// match exactly; without one, the listing must not contradict this
// edition's known publisher or format. A listing that neither confirms nor
// contradicts stays a staff-only Scout lead rather than a public listing.
export function isPlausibleLiveListing(listing: PlausibilityListing, edition: PlausibilityEdition) {
  const listingTitle = listing.listing_title ?? "";
  const seriesName = normaliseListingText(seriesSearchName(edition));
  const seriesAndVolumeMatch = seriesName.length >= 3
    && normaliseListingText(listingTitle).includes(seriesName)
    && hasMatchingVolume(listingTitle, edition.volume_number);
  if (!seriesAndVolumeMatch) return false;

  const candidateIsbn = listingIsbn(listingTitle);
  if (candidateIsbn) return Boolean(edition.isbn_13) && candidateIsbn === edition.isbn_13;

  if (formatContradicts(listingTitle, edition.format)) return false;

  const mentioned = mentionedPublisherKeys(listingTitle);
  if (mentioned.length) {
    const editionKey = editionPublisherKey(edition.publisher);
    return editionKey !== null && mentioned.includes(editionKey);
  }

  // No ISBN, no named publisher, no format contradiction: nothing actively
  // rules this listing out, but nothing confirms it either.
  return false;
}

// Scout stores active-listing leads for later human review, one search
// profile per exact edition. The listing text is the only evidence Scout has
// before a human opens the link, so pulling an ISBN/publisher/language out of
// the title lets the same contradiction check used for public live listings
// also flag a lead as a confident non-match, worth auto-dismissing instead of
// adding to a reviewer's queue.
export function listingConflictsWithEdition(listingTitle: string, edition: PlausibilityEdition): boolean {
  if (listingIsMultiVolumeLot(listingTitle, edition.volume_number)) return true;
  if (listingNamesOtherVolume(listingTitle, edition.volume_number)) return true;
  const candidateIsbn = listingIsbn(listingTitle);
  if (candidateIsbn && edition.isbn_13 && candidateIsbn !== edition.isbn_13) return true;
  if (formatContradicts(listingTitle, edition.format)) return true;
  const candidateLanguage = listingLanguage(listingTitle);
  if (candidateLanguage && edition.language && candidateLanguage.toLocaleLowerCase() !== edition.language.toLocaleLowerCase()) return true;
  const mentioned = mentionedPublisherKeys(listingTitle);
  if (mentioned.length) {
    const editionKey = editionPublisherKey(edition.publisher);
    if (editionKey === null || !mentioned.includes(editionKey)) return true;
  }
  return false;
}

// Whether a Scout lead may be shown to the public as a copy of this edition.
//
// A new lead has to pass the conservative plausibility check. A lead a person
// marked Watching used to be shown unconditionally, on the reasoning that a
// human had confirmed it. That is not what Watching records: it means "keep
// this in RAR", and 1,242 leads carry it. Listings for other books reached
// public edition pages that way. A Watching lead is still trusted over the
// automatic check, but not when its own title confidently contradicts the
// edition. The staff decision itself is never changed here; the lead stays
// Watching in Scout and only its public display is withheld.
export function isPublicLiveListing(
  listing: PlausibilityListing & { review_status: string },
  edition: PlausibilityEdition,
) {
  // A gold-foil, variant-cover, omnibus or other special printing shares the
  // plain volume's number (and often its ISBN), so it is never shown as a
  // copy of the plain edition -- the same rule sale approval uses.
  const editionText = [edition.title, edition.variant_name, edition.edition_statement, edition.format].filter(Boolean).join(" ");
  if (otherEditionWords([listing.listing_title], editionText).length) return false;
  // VIZ restarts JoJo volume numbers in every Part: "Part 4 Vol 3" is not Vol 3.
  if (isOtherJojoPart(listing.listing_title, edition)) return false;
  if (isTradingCardListing(listing.listing_title)) return false;
  if (listing.review_status === "watching") return !listingConflictsWithEdition(listing.listing_title ?? "", edition);
  return listing.review_status === "new" && isPlausibleLiveListing(listing, edition);
}

const PUBLISHER_DISPLAY_NAMES: Record<string, string> = {
  "viz media": "VIZ Media",
  kodansha: "Kodansha",
  "dark horse comics": "Dark Horse Comics",
  shueisha: "Shueisha",
  "epic comics": "Epic Comics",
  marvel: "Marvel",
  "graphitti designs": "Graphitti Designs",
  "yen press": "Yen Press",
  "seven seas": "Seven Seas",
  "vertical comics": "Vertical Comics",
  tokyopop: "Tokyopop",
  "del rey": "Del Rey",
  "udon entertainment": "Udon Entertainment",
  "one peace books": "One Peace Books",
  denpa: "Denpa",
};

function listingLanguage(text: string) {
  const normalized = text.toLocaleLowerCase();
  if (/\bjapanese\b/.test(normalized)) return "Japanese";
  if (/\benglish\b/.test(normalized)) return "English";
  return null;
}

export type ListingSignals = { isbn13: string | null; publisherName: string | null; language: string | null };

// Best-effort read of ISBN/publisher/language directly out of a listing
// title, for feeding a Scout match assessment something better than blank
// fields. None of this is treated as confirmed unless it lines up with the
// target edition's own recorded details.
export function extractListingSignals(listingTitle: string): ListingSignals {
  const mentioned = mentionedPublisherKeys(listingTitle);
  return {
    isbn13: listingIsbn(listingTitle),
    publisherName: mentioned.length ? (PUBLISHER_DISPLAY_NAMES[mentioned[0]] ?? null) : null,
    language: listingLanguage(listingTitle),
  };
}

export function listingType(payload: unknown) {
  if (!payload || typeof payload !== "object") return "Live listing";
  const item = (payload as { item?: unknown }).item;
  if (!item || typeof item !== "object") return "Live listing";
  const options = (item as { buyingOptions?: unknown }).buyingOptions;
  if (!Array.isArray(options)) return "Live listing";
  if (options.includes("AUCTION")) return "Auction";
  if (options.includes("FIXED_PRICE")) return "Buy it now";
  return "Live listing";
}

export function formatListingEnd(value: string | null) {
  if (!value) return "End time unavailable";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "End time unavailable";
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
    timeZoneName: "short",
  }).format(date);
}

// Public-facing end label. Returns null when eBay gave no end time, which
// is the norm for fixed-price listings: a Buy It Now with no end date has
// nothing to say about when it ends, and saying "End time unavailable" on
// five of six cards read as breakage rather than as an honest blank.
// Staff keep the explicit missing-value wording via formatListingEnd, where
// knowing the field is absent is the point.
export function formatListingEndLabel(value: string | null): string | null {
  const formatted = formatListingEnd(value);
  return formatted === "End time unavailable" ? null : `Ends ${formatted}`;
}

// Staff variant. During triage the absence of an end time is itself worth
// knowing, so it is stated rather than dropped -- but as a phrase that
// stands on its own instead of composing into "ends End time unavailable".
export function formatListingEndStaffLabel(value: string | null) {
  const formatted = formatListingEnd(value);
  return formatted === "End time unavailable" ? "no end time given" : `ends ${formatted}`;
}
