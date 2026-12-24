import assert from "node:assert/strict";
import { englishTitle, originalTitle } from "../lib/editionDisplay.ts";
assert.equal(englishTitle({ title: "進撃の巨人（５）", series: "Attack on Titan", volume_number: "5", language: "Japanese" }), "Attack on Titan Vol. 5");
assert.equal(originalTitle({ title: "進撃の巨人（５）", series: "Attack on Titan", volume_number: "5", language: "Japanese" }), "進撃の巨人（５）");
assert.equal(englishTitle({ title: "SAKAMOTO DAYS vol.2", series: "Sakamoto Days", volume_number: "2", language: "Japanese" }), "Sakamoto Days Vol. 2");
assert.equal(englishTitle({ title: "Akira, Volume 3", series: "Akira", volume_number: "3", language: "English" }), "Akira Vol. 3");
assert.equal(englishTitle({ title: "週刊少年ジャンプ", series: "Weekly Shonen Jump", volume_number: null, language: "Japanese" }), "Weekly Shonen Jump");
const name = (title, series, volume_number) => englishTitle({ title, series, volume_number, language: "English" });
assert.equal(name("ONE PIECE 1", "One Piece", "1"), "One Piece Vol. 1");
assert.equal(name("Bleach, Vol. 1: Strawberry and the Soul Reapers", "Bleach", "1"), "Bleach Vol. 1");
assert.equal(name("Hunter x Hunter, Volume 2", "Hunter × Hunter", "2"), "Hunter × Hunter Vol. 2");
assert.equal(name("Kagurabachi", "Kagurabachi", "1"), "Kagurabachi Vol. 1");
// Kept as they are: these say it is a different book.
for (const [title, series, volume] of [["One Piece (Omnibus Edition), Vol. 1", "One Piece", "1"], ["One Piece, Vol. 11", "One Piece", "1"], ["Attack on Titan: Colossal Edition 1", "Attack on Titan", "1"], ["Dragon Ball Z, Vol. 1", "Dragon Ball", "1"], ["Naruto (3-in-1 Edition), Vol. 1", "Naruto", "1"], ["20th Century Boys 3", "20th Century Boys", "4"]]) {
  assert.equal(name(title, series, volume), title);
}
console.log("edition display: passed");
