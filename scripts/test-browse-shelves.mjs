import assert from "node:assert/strict";
import { browseCardTitle, isCollectedFormat } from "../lib/browseOrder.ts";
assert.equal(browseCardTitle({ title: "ONE PIECE 1", series: "One Piece" }), "One Piece 1");
assert.equal(browseCardTitle({ title: "BLAME! 1", series: "BLAME!" }), "BLAME! 1");
assert.equal(browseCardTitle({ title: "One Piece, Vol. 3", series: "One Piece" }), "One Piece, Vol. 3");
assert.equal(browseCardTitle({ title: "NARUTO -ナルト- 1", series: "Naruto" }), "Naruto -ナルト- 1");
assert.equal(browseCardTitle({ title: "鬼滅の刃 1", series: "Demon Slayer" }), "鬼滅の刃 1");
assert.equal(isCollectedFormat({ title: "One Piece (Omnibus Edition), Vol. 13", edition_statement: null }), true);
assert.equal(isCollectedFormat({ title: "Rurouni Kenshin (3-in-1 Edition), Vol. 1", edition_statement: null }), true);
assert.equal(isCollectedFormat({ title: "One Piece, Vol. 13", edition_statement: null }), false);
console.log("browse helpers ok");

import { secondaryPrintingIds } from "../lib/browseOrder.ts";
const ed = (id, publisher, volume, extra = {}) => ({ id, title: `One Piece, Vol. ${volume}`, series: "One Piece", volume_number: String(volume), language: "English", collectible_type: "tankobon", issue_year: null, issue_number_label: null, publisher, ...extra });
const shelf = [
  ...Array.from({ length: 18 }, (_, i) => ed(`viz${i + 1}`, "VIZ Media", i + 1)),
  ed("gol2", "Gollancz", 2), ed("gol10", "Gollancz", 10), ed("tan3", "Tandem Library", 3), ed("tan5", "Tandem Library", 5),
  ed("omni1", "VIZ Media", 1, { title: "One Piece (Omnibus Edition), Vol. 1" }), ed("omni13", "VIZ Media", 13, { title: "One Piece (Omnibus Edition), Vol. 13" }),
  ed("jp1", "Shueisha", 1, { language: "Japanese", title: "ONE PIECE 1" }), ed("jp13", "Shueisha", 13, { language: "Japanese", title: "ONE PIECE 13" }),
  { ...ed("rk1", "VIZ Media", 1, { series: "Rurouni Kenshin", title: "Rurouni Kenshin (3-in-1 Edition), Vol. 1" }) },
];
const hidden = secondaryPrintingIds(shelf, (value) => value ?? "");
assert.deepEqual([...hidden].sort(), ["gol10", "gol2", "omni1", "omni13", "tan3", "tan5"]);
assert.equal(hidden.has("jp1"), false, "the Japanese line keeps its own shelf");
assert.equal(hidden.has("rk1"), false, "a series whose only English line is collected keeps it");
console.log("shelf edition checks passed");

// Public listings: a special printing is never shown as the plain edition.
import { isPublicLiveListing } from "../lib/liveListings.ts";
const plainOP2 = { title: "One Piece, Vol. 2", series: "One Piece", volume_number: "2", language: "English", publisher: "VIZ Media", format: "Paperback" };
const watching = (title) => ({ listing_title: title, review_status: "watching", listing_price: 10, currency: "USD" });
assert.equal(isPublicLiveListing(watching("Gold Foil One Piece volume 2, VIZ Media, English manga rare"), plainOP2), false);
assert.equal(isPublicLiveListing(watching("Dragon Ball 3 in 1 TPB Volume 11 Manga - English Language"), { ...plainOP2, title: "Dragon Ball, Vol. 11", series: "Dragon Ball", volume_number: "11" }), false);
const baki6 = { title: "Baki the Grappler Vol. 6", series: "Baki the Grappler", volume_number: "6", language: "English", publisher: "Kodama Tales Inc.", edition_statement: "Perfect Edition" };
assert.equal(isPublicLiveListing(watching("Baki The Grappler (Perfect Edition) Vol. 6 by Keisuke Itagaki (English) Paperback"), baki6), true,
  "the edition's own statement allows its own wording");
console.log("public listing edition checks passed");
