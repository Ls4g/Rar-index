import assert from "node:assert/strict";
import { editionSearchName, editionSearchText } from "../lib/editionSearchText.ts";
const base = { title: "One Piece, Vol. 1", series: "One Piece", volume_number: "1", language: "English", publisher: "VIZ Media LLC", isbn_13: "9781569319017", edition_statement: null, collectible_type: null, issue_number_label: null, issue_year: null };
assert.equal(editionSearchName(base), "One Piece, Vol. 1");
assert.equal(editionSearchName({ ...base, title: "One Piece", volume_number: "11" }), "One Piece, Vol. 11");
assert.equal(editionSearchName({ ...base, title: "One Piece, Vol. 11", volume_number: "1" }), "One Piece, Vol. 11, Vol. 1"); // never hides a mismatch
assert.equal(editionSearchName({ ...base, title: "ワンピース 01", language: "Japanese" }), "One Piece Vol. 1 (Japanese)");
assert.equal(editionSearchName({ ...base, title: "Weekly Shonen Jump", series: "Weekly Shonen Jump", collectible_type: "zasshi", issue_number_label: "No. 34", issue_year: 1997 }), "Weekly Shonen Jump No. 34 1997");
const none = editionSearchText(base, 0, 0);
assert.ok(!/sale|sold|price/i.test(none.title + none.description)); // no price promise without evidence
const priced = editionSearchText(base, 12, 1);
assert.equal(priced.title, "One Piece, Vol. 1 — sale prices and edition details | RAR Index");
assert.match(priced.description, /VIZ Media, English edition, ISBN 9781569319017\. See what it sold for: 12 verified sales, 1 of a proven first print, linked/);
console.log("Edition search text checks passed.");
