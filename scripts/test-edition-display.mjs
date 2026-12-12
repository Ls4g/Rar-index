import assert from "node:assert/strict";
import { englishTitle, originalTitle } from "../lib/editionDisplay.ts";
assert.equal(englishTitle({ title: "進撃の巨人（５）", series: "Attack on Titan", volume_number: "5", language: "Japanese" }), "Attack on Titan Vol. 5");
assert.equal(originalTitle({ title: "進撃の巨人（５）", series: "Attack on Titan", volume_number: "5", language: "Japanese" }), "進撃の巨人（５）");
assert.equal(englishTitle({ title: "SAKAMOTO DAYS vol.2", series: "Sakamoto Days", volume_number: "2", language: "Japanese" }), "SAKAMOTO DAYS vol.2");
assert.equal(englishTitle({ title: "Akira, Volume 3", series: "Akira", volume_number: "3", language: "English" }), "Akira, Volume 3");
assert.equal(englishTitle({ title: "週刊少年ジャンプ", series: "Weekly Shonen Jump", volume_number: null, language: "Japanese" }), "Weekly Shonen Jump");
console.log("edition display: passed");
