import assert from "node:assert/strict";
import { prepareSaleDecision } from "../lib/preparedSaleDecision.ts";

const check = (overrides = {}) => ({
  provider: "eBay Trading GetItem", state: "completed_sold", httpStatus: 200,
  checkedAt: "2026-10-22T12:00:00Z",
  rawResponse: { final_response: {
    listingStatus: "completed", quantitySold: 1,
    price: { value: 42, currency: "GBP" }, endTime: "2026-10-21T18:00:00Z",
    title: "Naruto Vol. 1 English VIZ Manga", bestOfferEnabled: false,
    imageUrls: ["https://i.ebayimg.com/images/g/photo/s-l1600.jpg"], itemSpecifics: [],
    ...overrides,
  } },
});
const row = (overrides = {}) => ({
  id: "outcome-1", externalId: "123456789012", status: "sold_candidate",
  sourceListingUrl: "https://www.ebay.co.uk/itm/123456789012",
  listingTitle: "Naruto Vol. 1 English VIZ Manga", soldPrice: 42,
  soldCurrency: "GBP", soldAt: "2026-10-21T18:00:00Z", buyingFormat: "AUCTION",
  matchConflicts: [], matchConfidence: "partial", checks: [check()], ...overrides,
});

const raw = prepareSaleDecision(row());
assert.equal(raw.ready, true);
assert.equal(raw.grading, "raw");
assert.equal(raw.printing, "printing_not_identified");
assert.equal(raw.imageUrls.length, 1);

const graded = prepareSaleDecision(row({
  listingTitle: "Naruto Vol. 1 CGC 9.8",
  checks: [check({ title: "Naruto Vol. 1 CGC 9.8" })],
}));
assert.equal(graded.ready, true);
assert.equal(graded.grading, "graded");
assert.equal(graded.gradingCompany, "CGC");
assert.equal(graded.gradeLabel, "9.8");

assert.equal(prepareSaleDecision(row({ buyingFormat: "BEST_OFFER" })).ready, false);
assert.match(prepareSaleDecision(row({ checks: [check({ quantitySold: 2 })] })).reason, /more than one copy/);
assert.match(prepareSaleDecision(row({ soldPrice: 99 })).reason, /does not agree/);
assert.match(prepareSaleDecision(row({ matchConflicts: ["wrong publisher"] })).reason, /Edition conflict/);
assert.match(prepareSaleDecision(row({ matchConfidence: "insufficient" })).reason, /does not establish/);
assert.match(prepareSaleDecision(row({
  listingTitle: "Kagurabachi, 2024 official convention banner Chicago comic Con",
  matchConfidence: "insufficient",
  checks: [check({ title: "Kagurabachi, 2024 official convention banner Chicago comic Con" })],
})).reason, /does not establish/);
assert.match(prepareSaleDecision(row({ sourceListingUrl: "https://www.ebay.co.uk/itm/999999999999" })).reason, /do not match/);
assert.match(prepareSaleDecision(row({ checks: [check({ imageUrls: [] })] })).reason, /photos/);
assert.match(prepareSaleDecision(row({
  listingTitle: "Naruto Vol. 1 first print",
  checks: [check({ title: "Naruto Vol. 1 first print" })],
})).reason, /copyright-page/);
assert.match(prepareSaleDecision(row({
  listingTitle: "Naruto CGC graded",
  checks: [check({ title: "Naruto CGC graded" })],
})).reason, /exact grade/);
assert.match(prepareSaleDecision(row({
  listingTitle: "Dr Stone Manga Volumes 1 2 3",
  checks: [check({ title: "Dr Stone Manga Volumes 1 2 3" })],
})).reason, /multi-volume lot/);
assert.equal(prepareSaleDecision(row({ status: "ended_pending_check" })).ready, false);
assert.match(prepareSaleDecision(row({ status: "ended_pending_check", checks: [] })).reason, /eBay has not checked/);

console.log("Prepared sale decisions: all checks passed.");

// eBay's own ISBN for the item can settle a vague title, and a different ISBN blocks.
const naruto13 = "9781569319000";
const vague = { matchConfidence: "insufficient", editionIsbn13: naruto13 };
assert.match(prepareSaleDecision(row(vague)).reason, /does not establish/, "no listed ISBN: still unsure");
const byIsbn = prepareSaleDecision(row({ ...vague, checks: [check({ itemSpecifics: [{ name: "ISBN", values: ["9781569319000"] }] })] }));
assert.equal(byIsbn.ready, true, "matching ISBN in item specifics settles an insufficient title");
assert.equal(byIsbn.isbnMatch, true);
assert.equal(prepareSaleDecision(row({ ...vague, checks: [check({ productIdentifiers: ["1569319006"] })] })).ready, true,
  "an ISBN-10 product identifier is compared as ISBN-13");
assert.match(prepareSaleDecision(row({ matchConfidence: "partial", editionIsbn13: naruto13,
  checks: [check({ itemSpecifics: [{ name: "ISBN-13", values: ["9781421536255"] }] })] })).reason,
  /lists ISBN 9781421536255/, "a different ISBN blocks even a confident title");
assert.match(prepareSaleDecision(row({ ...vague, matchConflicts: ["omnibus"],
  checks: [check({ itemSpecifics: [{ name: "ISBN", values: ["9781569319000"] }] })] })).reason,
  /Edition conflict/, "title conflicts still win over an ISBN match");
assert.equal(prepareSaleDecision(row({ editionIsbn13: naruto13 })).isbnMatch, false);
console.log("ISBN evidence checks passed");

// Best Offer: everything else checks out -> ask a person for the sold-page price.
import { fastReviewLabel as label, STAFF_ACCEPTED_PRICE_PROVIDER as STAFF } from "../lib/preparedSaleDecision.ts";
const bo = { buyingFormat: "FIXED_PRICE,BEST_OFFER", status: "ambiguous", soldPrice: null, soldCurrency: null, soldAt: null,
  checks: [check({ bestOfferEnabled: true, price: { value: 10, currency: "USD" } })] };
const needsPrice = prepareSaleDecision(row(bo));
assert.equal(needsPrice.ready, false);
assert.equal(needsPrice.acceptedPriceNeeded, true);
assert.equal(needsPrice.listPrice, 10);
assert.equal(needsPrice.currency, "USD");
assert.equal(label(needsPrice).needsPrice, true);
assert.notEqual(prepareSaleDecision(row({ ...bo, checks: [check({ bestOfferEnabled: true, quantitySold: 2 })] })).acceptedPriceNeeded, true,
  "a multi-copy Best Offer never asks for a price");
assert.notEqual(prepareSaleDecision(row({ ...bo, matchConfidence: "insufficient" })).acceptedPriceNeeded, true,
  "an unclear edition is not offered for pricing");
const staff = (price, currency = "USD") => ({ provider: STAFF, state: "completed_sold", httpStatus: null, checkedAt: "2026-10-22T13:00:00Z",
  rawResponse: { item_price_excluding_buyer_fee: price, currency } });
const typed = prepareSaleDecision(row({ ...bo, status: "sold_candidate", soldPrice: 7, soldCurrency: "USD", soldAt: "2026-10-21T18:00:00Z",
  checks: [staff(7), check({ bestOfferEnabled: true, price: { value: 10, currency: "USD" } })] }));
assert.equal(typed.ready, true, "a typed accepted price makes the Best Offer approvable");
assert.equal(typed.price, 7);
assert.match(prepareSaleDecision(row({ ...bo, status: "sold_candidate", soldPrice: 12, soldCurrency: "USD", soldAt: "2026-10-21T18:00:00Z",
  checks: [staff(12), check({ bestOfferEnabled: true, price: { value: 10, currency: "USD" } })] })).reason, /above the advertised/);
assert.match(prepareSaleDecision(row({ ...bo, status: "sold_candidate", soldPrice: 7, soldCurrency: "GBP", soldAt: "2026-10-21T18:00:00Z",
  checks: [staff(7, "GBP"), check({ bestOfferEnabled: true, price: { value: 10, currency: "USD" } })] })).reason, /different currency/);
assert.equal(prepareSaleDecision(row({ ...bo, soldPrice: 7, soldCurrency: "USD", soldAt: "2026-10-21T18:00:00Z",
  checks: [staff(7), check({ bestOfferEnabled: true, price: { value: 10, currency: "USD" } })] })).ready, false,
  "still ambiguous (price not yet recorded on the outcome): not approvable");
console.log("Best Offer price checks passed");

// Other-edition words: never one-tap approvable for the plain edition.
import { otherEditionWords } from "../lib/preparedSaleDecision.ts";
const plain = "One Piece, Vol. 1";
assert.deepEqual(otherEditionWords(["One Piece Volume 1 First Print Edition Manga English Volume Gold Foil"], plain), ["foil cover"]);
assert.deepEqual(otherEditionWords(["One Piece Vol 1 Gold Foil"], "One Piece, Vol. 1 Gold Foil"), [], "the foil edition itself is fine");
assert.deepEqual(otherEditionWords(["Nana 25th Anniversary Edition Vol 1 Vivienne Westwood BAM Exclusive"], "Nana, Vol. 1"), ["variant or exclusive cover"]);
assert.deepEqual(otherEditionWords(["Blame! Master Edition Vol 1"], "BLAME!, Vol. 1"), ["Master Edition"]);
assert.deepEqual(otherEditionWords(["Rurouni Kenshin 3-In-1 #1 (1-2-3) (Viz January 2017)"], "Rurouni Kenshin, Vol. 1"), ["omnibus"]);
assert.deepEqual(otherEditionWords(["Rurouni Kenshin 3-In-1 #1"], "Rurouni Kenshin (3-in-1 Edition), Vol. 1"), []);
assert.deepEqual(otherEditionWords(["Soul Eater: The Perfect Edition Vol 1 Hardcover"], "Soul Eater, Vol. 1"), ["deluxe or collector's edition"]);
assert.deepEqual(otherEditionWords(["JoJo's Bizarre Adventure Vol 1 Hardcover English Manga"], "JoJo's Bizarre Adventure, Vol. 1"), [], "hardcover alone says nothing");
assert.deepEqual(otherEditionWords(["Naruto Vol. 1 English VIZ Manga"], "Naruto, Vol. 1"), []);
assert.match(prepareSaleDecision(row({ listingTitle: "Naruto Vol. 1 Gold Foil", editionText: "Naruto, Vol. 1",
  checks: [check({ title: "Naruto Vol. 1 Gold Foil" })] })).reason, /foil cover/);
assert.equal(prepareSaleDecision(row({ editionText: "Naruto, Vol. 1" })).ready, true);
assert.notEqual(prepareSaleDecision(row({ buyingFormat: "FIXED_PRICE,BEST_OFFER", status: "ambiguous", soldPrice: null, soldCurrency: null, soldAt: null,
  listingTitle: "Naruto Vol. 1 Gold Foil", editionText: "Naruto, Vol. 1",
  checks: [check({ title: "Naruto Vol. 1 Gold Foil", bestOfferEnabled: true })] })).acceptedPriceNeeded, true,
  "a foil listing is never offered for Best Offer pricing against the plain edition");
console.log("Other-edition checks passed");

// Japanese editions need the listing to say Japanese (or eBay's ISBN to match).
import { saysJapanese } from "../lib/preparedSaleDecision.ts";
const jpBo = { buyingFormat: "FIXED_PRICE,BEST_OFFER", status: "ambiguous", soldPrice: null, soldCurrency: null, soldAt: null,
  editionLanguage: "Japanese", editionIsbn13: "9784088804163" };
const bc = "Yuki Tabata Black Clover, Vol. 1 (Paperback) Black Clover";
assert.match(prepareSaleDecision(row({ ...jpBo, listingTitle: bc, checks: [check({ title: bc, bestOfferEnabled: true })] })).reason, /never says the copy is Japanese/,
  "an English-looking listing is not offered against the Japanese edition");
const jpTitle = "Black Clover Vol 1 Japanese Manga Shueisha";
assert.equal(prepareSaleDecision(row({ ...jpBo, listingTitle: jpTitle, checks: [check({ title: jpTitle, bestOfferEnabled: true })] })).acceptedPriceNeeded, true);
assert.equal(prepareSaleDecision(row({ ...jpBo, listingTitle: bc, checks: [check({ title: bc, bestOfferEnabled: true, itemSpecifics: [{ name: "ISBN", values: ["9784088804163"] }] })] })).acceptedPriceNeeded, true,
  "eBay listing the Japanese ISBN is enough");
assert.equal(saysJapanese(["ブラッククローバー 1巻"]), true);
assert.equal(saysJapanese(["Black Clover 1"], [{ name: "Language", values: ["Japanese"] }]), true);
assert.equal(saysJapanese(["Black Clover 1 with OBI"]), true);
assert.equal(saysJapanese(["Black Clover Vol 1 English"]), false);
assert.equal(prepareSaleDecision(row({ editionLanguage: "English" })).ready, true, "English editions are unaffected");
console.log("Japanese-language checks passed");
