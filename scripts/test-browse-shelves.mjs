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
