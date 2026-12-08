import { ebayMarketplaceFromUrl, extractEbayLegacyItemId } from "./ebayEvidence.ts";
import { detectGradingEvidence } from "./submittedSale.ts";
import { outcomeIsBestOffer, storedLegacyItemId } from "./outcomeSaleConfirmation.ts";
import { listingIsMultiVolumeLot } from "./liveListings.ts";

export type SaleCheckEvidence = {
  provider: string;
  state: string | null;
  httpStatus: number | null;
  checkedAt: string;
  rawResponse: unknown;
};

export type PreparedSaleInput = {
  id: string;
  externalId: string;
  status: string;
  sourceListingUrl: string;
  listingTitle: string;
  soldPrice: number | null;
  soldCurrency: string | null;
  soldAt: string | null;
  buyingFormat: string | null;
  matchConflicts: string[];
  matchConfidence: string | null;
  /** The RAR edition's ISBN-13, so an ISBN eBay lists for the item can settle (or contradict) the match. */
  editionIsbn13?: string | null;
  /** The RAR edition's title, variant name, edition statement and format, so a listing for a different edition of the same volume is caught. */
  editionText?: string | null;
  /** The RAR edition's language. */
  editionLanguage?: string | null;
  checks: SaleCheckEvidence[];
};

export type PreparedSaleDecision = {
  ready: boolean;
  reason: string | null;
  price: number | null;
  currency: string | null;
  soldAt: string | null;
  grading: "raw" | "graded" | null;
  gradingCompany: string | null;
  gradeLabel: string | null;
  printing: "printing_not_identified";
  imageUrls: string[];
  itemSpecifics: Array<{ name: string; values: string[] }>;
  checkedAt: string | null;
  /** True when eBay's own item record lists this edition's ISBN. */
  isbnMatch?: boolean;
  /**
   * Best Offer listing that passes every other check and only needs the price
   * eBay prints on its sold page, read by a person. listPrice is the advertised
   * price eBay's API reports (the ceiling for the accepted price).
   */
  acceptedPriceNeeded?: boolean;
  listPrice?: number | null;
};

/** Audit provider written when staff type the accepted price from eBay's sold page. */
export const STAFF_ACCEPTED_PRICE_PROVIDER = "eBay sold page — staff observed accepted price";

function object(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown> : null;
}

function validImage(value: unknown): value is string {
  if (typeof value !== "string") return false;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && (url.hostname === "ebayimg.com" || url.hostname.endsWith(".ebayimg.com"));
  } catch { return false; }
}

function empty(reason: string): PreparedSaleDecision {
  return {
    ready: false, reason, price: null, currency: null, soldAt: null,
    grading: null, gradingCompany: null, gradeLabel: null,
    printing: "printing_not_identified", imageUrls: [], itemSpecifics: [], checkedAt: null,
  };
}


function isbn13(value: string): string | null {
  const clean = value.replace(/[^0-9Xx]/g, "").toUpperCase();
  if (/^97[89]\d{10}$/.test(clean)) return clean;
  if (!/^\d{9}[\dX]$/.test(clean)) return null;
  const firstTwelve = `978${clean.slice(0, 9)}`;
  const total = [...firstTwelve].reduce((sum, digit, index) => sum + Number(digit) * (index % 2 === 0 ? 1 : 3), 0);
  return `${firstTwelve}${(10 - (total % 10)) % 10}`;
}

/**
 * ISBNs eBay itself lists for the item: item specifics named ISBN/EAN, plus
 * the catalogue product identifiers. Seller-entered, so a match settles an
 * otherwise vague title only for a person's review, and a mismatch blocks.
 */
export function listedIsbns(raw: Record<string, unknown> | null, itemSpecifics: Array<{ name: string; values: string[] }>): string[] {
  const fromSpecifics = itemSpecifics
    .filter((specific) => /\b(?:isbn(?:-?1[03])?|ean)\b/i.test(specific.name))
    .flatMap((specific) => specific.values);
  const fromProduct = Array.isArray(raw?.productIdentifiers)
    ? raw.productIdentifiers.filter((value): value is string => typeof value === "string") : [];
  return [...new Set([...fromSpecifics, ...fromProduct].map(isbn13).filter((value): value is string => Boolean(value)))];
}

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

/** A draft for a human decision, not an automated sale verification. */
export function prepareSaleDecision(input: PreparedSaleInput): PreparedSaleDecision {
  const check = input.checks.find((entry) => entry.provider === "eBay Trading GetItem");
  const wrapper = object(check?.rawResponse);
  const raw = object(wrapper?.final_response) ?? wrapper;
  const imageUrls = Array.isArray(raw?.imageUrls) ? [...new Set(raw.imageUrls.filter(validImage))].slice(0, 12) : [];
  const itemSpecifics = Array.isArray(raw?.itemSpecifics) ? raw.itemSpecifics.flatMap((entry) => {
    const value = object(entry);
    return typeof value?.name === "string" && Array.isArray(value.values)
      ? [{ name: value.name, values: value.values.filter((part): part is string => typeof part === "string") }]
      : [];
  }) : [];
  const title = typeof raw?.title === "string" && raw.title.trim() ? raw.title : input.listingTitle;
  const grade = detectGradingEvidence(title, itemSpecifics);
  const draft = {
    ...empty(""), imageUrls, itemSpecifics, checkedAt: check?.checkedAt ?? null,
    grading: grade.isGraded ? "graded" as const : "raw" as const,
    gradingCompany: grade.company || null, gradeLabel: grade.grade || null,
  };
  const needs = (reason: string): PreparedSaleDecision => ({ ...draft, ready: false, reason });

  if (input.status === "ended_pending_check" && !input.checks.length) {
    return needs("Apify found this in sold search, but eBay has not checked the original item yet.");
  }
  // eBay's API reports the advertised price for a Best Offer listing, never
  // the accepted one; the sold page prints it. Such a listing is held as
  // "ambiguous" until a person types that price in.
  const bestOffer = outcomeIsBestOffer(input.buyingFormat, input.listingTitle);
  if (input.status !== "sold_candidate" && !(bestOffer && input.status === "ambiguous")) {
    return needs("The sale and its paid amount have not been established yet.");
  }
  if (input.matchConflicts.length) return needs(`Edition conflict: ${input.matchConflicts[0]}`);
  const editionIsbn = input.editionIsbn13 ? isbn13(input.editionIsbn13) : null;
  const isbns = listedIsbns(raw, itemSpecifics);
  if (editionIsbn && isbns.length && !isbns.includes(editionIsbn)) {
    return needs(`eBay lists ISBN ${isbns[0]} for this item, not this edition's ${editionIsbn}.`);
  }
  const isbnMatches = Boolean(editionIsbn && isbns.includes(editionIsbn));
  if (input.matchConfidence === "insufficient" && !isbnMatches) return needs("The listing does not establish that this is the selected manga edition.");
  // A Japanese edition shares its series name and volume number with the
  // English one, and most English listings never say "English". So for a
  // Japanese edition the listing must positively say it is Japanese (or eBay
  // must list the Japanese ISBN); silence is not evidence.
  if (/^japanese$/i.test((input.editionLanguage ?? "").trim()) && !isbnMatches && !saysJapanese([title, input.listingTitle], itemSpecifics)) {
    return needs("This RAR edition is Japanese, but the listing never says the copy is Japanese. It may be the English edition.");
  }
  const otherEdition = otherEditionWords([title, input.listingTitle], input.editionText);
  if (otherEdition.length) {
    return needs(`The listing says ${otherEdition.join(" and ")}, which this RAR edition is not. It may be a different edition of the same volume.`);
  }
  if ([title, input.listingTitle].some((value) => listingIsMultiVolumeLot(value, 1)
    || /\b(?:vol(?:ume)?s?\.?|bk|books?)\s*\d+(?:\s*,?\s+\d+){2,}\b/i.test(value))) {
    return needs("This may be a multi-volume lot, not one copy of the selected edition.");
  }
  if (!ebayMarketplaceFromUrl(input.sourceListingUrl)) return needs("The source is not an original eBay listing URL.");
  const itemId = extractEbayLegacyItemId(input.sourceListingUrl);
  if (!itemId || itemId !== storedLegacyItemId(input.externalId)) return needs("The original eBay link and listing ID do not match.");
  if (!check || check.state !== "completed_sold" || check.httpStatus !== 200) {
    return needs("No current completed-sale check from eBay Trading is available.");
  }
  if (!raw || !["completed", "ended"].includes(String(raw.listingStatus ?? "").toLowerCase())) {
    return needs("The eBay check did not include a completed listing state.");
  }
  if (raw.quantitySold !== 1) return needs("This listing sold more than one copy, or its sold quantity is unknown.");
  // A Best Offer-enabled listing with no offer format recorded is still
  // priced by eBay's advertised amount, which may not be what was paid.
  if (!bestOffer && raw.bestOfferEnabled === true) return needs("Best Offer: the accepted amount is not in eBay's API response.");

  const rawPrice = object(raw.price);
  const apiPrice = typeof rawPrice?.value === "number" ? rawPrice.value : null;
  const currency = typeof rawPrice?.currency === "string" ? rawPrice.currency : null;
  const soldAt = typeof raw.endTime === "string" ? raw.endTime : null;
  if (!apiPrice || !Number.isFinite(apiPrice) || !currency || !soldAt) {
    return needs("The original eBay check did not include a price, currency and end date.");
  }
  let price = apiPrice;
  let staffPriced = false;
  if (bestOffer) {
    const staff = input.checks.find((entry) => entry.provider === STAFF_ACCEPTED_PRICE_PROVIDER && entry.state === "completed_sold");
    const staffRaw = object(staff?.rawResponse);
    const typed = typeof staffRaw?.item_price_excluding_buyer_fee === "number" ? staffRaw.item_price_excluding_buyer_fee : null;
    if (typed !== null) {
      if (typed > apiPrice + 0.005) return needs("The typed accepted price is above the advertised price, so it cannot be right.");
      if (staffRaw?.currency !== currency) return needs("The typed price is in a different currency from the eBay listing.");
      price = typed;
      staffPriced = true;
    }
  }
  if (!bestOffer || staffPriced) {
    if (!input.soldAt || Math.abs(price - Number(input.soldPrice)) > 0.005
      || currency !== input.soldCurrency || soldAt.slice(0, 10) !== input.soldAt.slice(0, 10)) {
      return needs("The stored sale amount or date does not agree with the original eBay check.");
    }
  }

  if (!imageUrls.length) return needs("eBay did not return listing photos for an in-RAR review.");

  if (grade.conflict || (grade.isGraded && (!grade.company || !grade.grade))) {
    return needs("The grading company or exact grade needs a closer look.");
  }
  // A seller's first-print claim is not copyright-page proof. Keep it in the
  // exception queue rather than make a one-tap approval silently file it as
  // an unidentified printing.
  if (/\b(?:(?:first|1st|second|2nd|third|3rd)\s+(?:print|printing|impression|edition)|\d+(?:th|st|nd|rd)\s+print(?:ing)?)\b|(?:第\s*\d+\s*刷|初版)/iu.test(title)) {
    return needs("Printing claim needs a copyright-page photo before approval.");
  }
  if (bestOffer && !staffPriced) {
    return {
      ...draft, ready: false, acceptedPriceNeeded: true, listPrice: apiPrice, currency, soldAt,
      reason: "Best Offer: open the eBay listing and type the price its sold page shows.",
    };
  }

  if (input.status !== "sold_candidate") return needs("The sale and its paid amount have not been established yet.");

  return {
    ready: true, reason: null, price, currency, soldAt,
    grading: grade.isGraded ? "graded" : "raw",
    gradingCompany: grade.isGraded ? grade.company : null,
    gradeLabel: grade.isGraded ? grade.grade : null,
    printing: "printing_not_identified",
    imageUrls, itemSpecifics, checkedAt: check.checkedAt, isbnMatch: isbnMatches,
  };
}

/**
 * One line for the fast review card: why RAR thinks this one looks right, or
 * why it is unsure. A label for a person, never a decision.
 */
export function fastReviewLabel(draft: PreparedSaleDecision | null | undefined): { looksRight: boolean; needsPrice: boolean; why: string } {
  if (!draft) return { looksRight: false, needsPrice: false, why: "RAR has not prepared this finding yet." };
  if (draft.acceptedPriceNeeded) {
    return {
      looksRight: false, needsPrice: true,
      why: `Best Offer. Everything else checks out: eBay confirms one copy sold on ${draft.soldAt?.slice(0, 10) ?? "an unknown date"}, with photos. Press O, then type the price eBay's sold page shows${draft.listPrice ? ` (advertised at ${draft.currency} ${draft.listPrice.toFixed(2)})` : ""}.`,
    };
  }
  if (!draft.ready) return { looksRight: false, needsPrice: false, why: draft.reason ?? "Needs a closer look." };
  const sold = draft.soldAt ? draft.soldAt.slice(0, 10) : "recently";
  const copy = draft.grading === "graded" ? `graded ${draft.gradingCompany ?? ""} ${draft.gradeLabel ?? ""}`.replace(/\s+/g, " ").trim() : "raw";
  return {
    looksRight: true, needsPrice: false,
    why: `eBay confirms one ${copy} copy sold on ${sold}, at the stored price, with photos.${draft.isbnMatch ? " eBay's item record lists this edition's ISBN." : " Nothing in the title conflicts with this RAR edition."} Check the cover and publisher match.`,
  };
}
