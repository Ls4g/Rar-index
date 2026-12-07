import assert from "node:assert/strict";
import { assessSeriesLines, nightlySeriesLimit, pickDueSeries, searchIntervalDays, seriesLinesFrom } from "../lib/seriesSearchSchedule.ts";
import { fastReviewLabel } from "../lib/preparedSaleDecision.ts";

const now = Date.parse("2026-12-08T01:40:00Z");
const daysAgo = (days) => new Date(now - days * 86_400_000).toISOString();

const editions = [
  ...Array.from({ length: 25 }, () => ({ series: "One Piece", language: "English" })),
  ...Array.from({ length: 2 }, () => ({ series: "ONE PIECE", language: "English" })),
  { series: "One Piece", language: "Japanese" },
  ...Array.from({ length: 10 }, () => ({ series: "BLAME!", language: "English" })),
  ...Array.from({ length: 13 }, () => ({ series: "Golgo 13", language: "English" })),
  ...Array.from({ length: 27 }, () => ({ series: "Claymore", language: "English" })),
  ...Array.from({ length: 4 }, () => ({ series: "Akira", language: "English" })),
  { series: "Nana", language: "Spanish" },
  { series: "", language: "English" },
];
const lines = seriesLinesFrom(editions);
const op = lines.find((line) => line.key === "one piece" && line.language === "English");
assert.equal(op.volumes, 27, "case variants of one series merge into one line");
assert.equal(op.label, "One Piece", "the most common spelling labels the line");
assert.ok(!lines.some((line) => line.key === "nana"), "only English and Japanese lines are searchable");

assert.equal(searchIntervalDays(null), 0);
assert.equal(searchIntervalDays({ last_status: "succeeded", last_queued_count: 22 }), 7);
assert.equal(searchIntervalDays({ last_status: "succeeded", last_queued_count: 8 }), 14);
assert.equal(searchIntervalDays({ last_status: "succeeded", last_queued_count: 0 }), 30);
assert.equal(searchIntervalDays({ last_status: "failed", last_queued_count: null }), 1);

const logs = [
  { series_key: "blame!", language: "English", last_started_at: daysAgo(1), last_status: "succeeded", last_queued_count: 8 },
  { series_key: "golgo 13", language: "English", last_started_at: daysAgo(6), last_status: "succeeded", last_queued_count: 22 },
  { series_key: "akira", language: "English", last_started_at: daysAgo(20), last_status: "succeeded", last_queued_count: 12 },
];
const assessed = assessSeriesLines(lines, logs, now);
assert.equal(assessed.find((line) => line.key === "blame!").isDue, false, "BLAME! (8 found) waits 14 days");
assert.equal(assessed.find((line) => line.key === "golgo 13").isDue, false, "Golgo 13 waits a week");
assert.equal(assessed.find((line) => line.key === "akira").isDue, true, "Akira is overdue");

const picked = pickDueSeries(lines, logs, 3, now).map((line) => `${line.key}/${line.language}`);
assert.deepEqual(picked, ["claymore/English", "one piece/English", "akira/English"],
  "never-searched lines first (largest first), then overdue; 1-volume lines are left to a person");
assert.deepEqual(pickDueSeries(lines, logs, 0, now), []);

assert.equal(nightlySeriesLimit(undefined), 3);
assert.equal(nightlySeriesLimit("0"), 0);
assert.equal(nightlySeriesLimit("50"), 10);
assert.equal(nightlySeriesLimit("nonsense"), 0, "a bad setting spends nothing");

const ready = fastReviewLabel({ ready: true, reason: null, price: 12, currency: "USD", soldAt: "2026-12-01T10:00:00Z", grading: "raw", gradingCompany: null, gradeLabel: null, printing: "printing_not_identified", imageUrls: ["x"], itemSpecifics: [], checkedAt: null });
assert.equal(ready.looksRight, true);
assert.match(ready.why, /one raw copy sold on 2026-12-01/);
const unsure = fastReviewLabel({ ready: false, reason: "This may be a multi-volume lot, not one copy of the selected edition." });
assert.equal(unsure.looksRight, false);
assert.match(unsure.why, /multi-volume lot/);
assert.equal(fastReviewLabel(null).looksRight, false);

console.log("series search schedule: all checks passed");
