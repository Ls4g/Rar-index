// The chart's trend line: rolling median of three, smoothed without overshoot.
//   node --experimental-strip-types scripts/test-price-trend.mjs
import assert from "node:assert/strict";
import { formatPrice } from "../lib/fx.ts";
import { headlinePrice, monotonePath, trendChange, trendMilestones, trendValues } from "../lib/priceTrend.ts";

// Berserk Vol. 1 (raw, printing not identified) as live on 10 Dec 2026, in £:
// the £15 and £16.5 copies are single high sales between ~£5 ones.
const berserk = [5.2, 5.1, 4.5, 4.9, 3.0, 5.8, 14.8, 4.4, 8.3, 16.6, 10.4, 4.6, 5.2, 3.1];
const trend = trendValues(berserk);
assert.equal(trend.length, berserk.length);
assert.ok(Math.max(...trend) < 11, `a single outlier must not set the peak (${Math.max(...trend)})`);
assert.ok(trend.every((value) => value >= Math.min(...berserk) && value <= Math.max(...berserk)));
assert.deepEqual(trendValues([4, 9]), [4, 9], "under three sales nothing is smoothed");
assert.deepEqual(trendValues([1, 100, 2]), [50.5, 2, 51]);

// No overshoot: every curve control point stays inside its segment's y-range.
const points = [{ x: 0, y: 50 }, { x: 10, y: 10 }, { x: 20, y: 40 }, { x: 30, y: 40 }, { x: 40, y: 0 }];
const path = monotonePath(points);
const segments = [...path.matchAll(/C ([\d.-]+) ([\d.-]+) ([\d.-]+) ([\d.-]+) ([\d.-]+) ([\d.-]+)/g)];
assert.equal(segments.length, points.length - 1);
segments.forEach((segment, index) => {
  const [lo, hi] = [Math.min(points[index].y, points[index + 1].y), Math.max(points[index].y, points[index + 1].y)];
  for (const y of [Number(segment[2]), Number(segment[4])]) assert.ok(y >= lo - 0.05 && y <= hi + 0.05, `segment ${index} overshoots: ${y}`);
});
assert.equal(monotonePath([{ x: 5, y: 5 }]), "M 5.0 5.0");

assert.equal(trendChange([10, 12.5]), 25);
assert.equal(trendChange([0, 5]), null);
assert.equal(trendChange([7]), null);
// Milestones: the start plus real turns of 10%+, never every wobble.
assert.deepEqual(trendMilestones(trend), [0, 3, 9], "Berserk: start £5.20, low £4.50, peak £10.40");
assert.deepEqual(trendMilestones([10, 10.2, 10.1, 10.3, 10.2]), [0], "small wobbles are not milestones");
assert.deepEqual(trendMilestones([5, 5]), [0]);
assert.deepEqual(trendMilestones([]), []);
console.log("price trend checks passed");

// Under ten sales the lead price is their median and no percentage is claimed.
// One Piece vol. 1 (Japanese, raw first prints) as live on 24 Dec 2026, in £.
const onePiece = [1067.33, 475.17, 492, 411, 246, 222.38, 531.4];
const small = headlinePrice(onePiece, onePiece);
assert.equal(small.value, 475.17);
assert.equal(small.change, null);
const large = headlinePrice(berserk, berserk);
assert.equal(large.isTrend, true);
assert.ok(large.change !== null);
assert.equal(headlinePrice([], []), null);
// "$" is US dollars only.
assert.equal(formatPrice(1990, "AUD"), "A$1,990.00");
assert.equal(formatPrice(680, "USD"), "$680.00");
assert.equal(formatPrice(531.4, "GBP"), "£531.40");
