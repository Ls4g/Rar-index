import assert from "node:assert/strict";
import { isCoverUpgradeCandidate, isCoverUpgradeDue, UPGRADEABLE_COVER_SOURCES } from "../lib/coverUpgrade.ts";

const changed = "2026-12-11T00:00:00.000Z";
// Never scanned, or scanned before the current sources existed: due.
assert.equal(isCoverUpgradeDue(null, changed), true);
assert.equal(isCoverUpgradeDue("2026-10-20T19:07:00.000Z", changed), true);
// Scanned with the current sources: not asked again until a source is added.
assert.equal(isCoverUpgradeDue("2026-12-18T11:00:00.000Z", changed), false);

const current = "https://covers.openlibrary.org/b/id/123-L.jpg";
// A publisher image is an upgrade.
assert.equal(isCoverUpgradeCandidate({ sourceName: "VIZ Media", coverImageUrl: "https://dw9to29mmj727.cloudfront.net/products/1421516530.jpg" }, current), true);
assert.equal(isCoverUpgradeCandidate({ sourceName: "Shueisha Direct", coverImageUrl: "https://example.test/a.jpg" }, current), true);
// What the edition already uses is never suggested back.
for (const sourceName of UPGRADEABLE_COVER_SOURCES) assert.equal(isCoverUpgradeCandidate({ sourceName, coverImageUrl: "https://example.test/b.jpg" }, current), false);
// The same image from another source is not a change.
assert.equal(isCoverUpgradeCandidate({ sourceName: "VIZ Media", coverImageUrl: current }, current), false);
console.log("cover upgrade: 9 checks passed");
