// node --experimental-strip-types scripts/test-series-sold-search.mjs
import { matchSeriesVolume, planSeriesQueue, sellerPublisherName, seriesSearchQuery } from "../lib/seriesSoldSearch.ts";

let failed = 0;
const check = (name, ok) => { console.log(`${ok ? "ok  " : "FAIL"} ${name}`); if (!ok) failed += 1; };

const ed = (v, extra = {}) => ({ id: `ds-${v}`, title: `Dr. STONE, Vol. ${v}`, series: "Dr. STONE", volume_number: String(v), language: "English", publisher: "VIZ Media", isbn_13: `97819747${String(v).padStart(5, "0")}`, format: "Paperback", ...extra });
const line = Array.from({ length: 27 }, (_, i) => ed(i + 1));

check("query without publisher", seriesSearchQuery("Dr. STONE", "English") === "Dr. STONE (manga,English) -japanese -omnibus -vhs -dvd -figure -toy");
check("query with VIZ Media", seriesSearchQuery("Dr. STONE", "English", "VIZ Media") === "Dr. STONE (manga,English,VIZ) -japanese -omnibus -vhs -dvd -figure -toy");
check("multi-word publisher quoted", seriesSearchQuery("Astro Boy", "English", "Dark Horse Comics") === 'Astro Boy (manga,English,"Dark Horse") -japanese -omnibus -vhs -dvd -figure -toy');
check("Japanese line keeps Japanese listings", seriesSearchQuery("Attack on Titan", "Japanese", "Kodansha") === "Attack on Titan (manga,Japanese,Kodansha) -omnibus -vhs -dvd -figure -toy");
check("omnibus line keeps omnibus listings", !seriesSearchQuery("Vagabond", "English", "VIZ Media", { omnibusLine: true }).includes("-omnibus"));
check("no vol in the group", !/[(,]vol[,)]/.test(seriesSearchQuery("Golgo 13", "English", "VIZ Media")));
check("brackets in a series name stripped", seriesSearchQuery("Hunter (x) Hunter", "English", null).startsWith("Hunter x Hunter (manga,English)"));
check("publisher suffixes dropped", sellerPublisherName("Kodansha Comics") === "Kodansha" && sellerPublisherName("Yen Press") === "Yen Press");
check("query refuses other languages", seriesSearchQuery("Dr. STONE", "Spanish") === null);

const pick = (title) => matchSeriesVolume(title, line);
check("Vol. 1 -> 1, not 10-19", pick("Dr. STONE Vol. 1 English Manga Paperback").edition?.volume_number === "1");
check("Vol 12 -> 12", pick("Dr. Stone, Vol. 12 (12) Riichiro Inagaki VIZ").edition?.volume_number === "12");
check("Volume 27 -> 27", pick("Dr STONE Volume 27 English manga").edition?.volume_number === "27");
check("no volume is dropped", pick("Dr. Stone English manga lot paperback").kind === "drop");
check("range 1-5 is dropped", pick("Dr. STONE Vol 1-5 English manga").kind === "drop");
check("vol 30 not in RAR is dropped", pick("Dr. STONE Vol. 30 English").code === "volume_not_in_rar");
check("two editions of one volume is dropped", matchSeriesVolume("Dr. STONE Vol. 3", [...line, ed(3, { id: "other-3" })]).code === "several_editions");

const rows = [
  { itemId: "111111111", url: "https://www.ebay.com/itm/111111111", title: "Dr. STONE Vol. 4 English Manga", keyword: "Dr. STONE (manga,English,VIZ) -japanese -omnibus -vhs -dvd -figure -toy", soldPrice: 8, soldCurrency: "USD", listingType: "buy_it_now" },
  { itemId: "222222222", url: "https://www.ebay.com/itm/222222222", title: "Dr. Stone manga volumes 1 2 3 4 5 6 7 8 English", keyword: "Dr. STONE (manga,English,VIZ) -japanese -omnibus -vhs -dvd -figure -toy", soldPrice: 40, soldCurrency: "USD" },
  { itemId: "333333333", url: "https://www.ebay.com/itm/333333333", title: "Dr. STONE Vol. 6 German Manga", keyword: "Dr. STONE (manga,English,VIZ) -japanese -omnibus -vhs -dvd -figure -toy", soldPrice: 5, soldCurrency: "USD" },
  { itemId: "444444444", url: "https://www.ebay.com/itm/444444444", title: "Dr. STONE Vol. 9", keyword: "something else", soldPrice: 5, soldCurrency: "USD" },
  { itemId: "111111111", url: "https://www.ebay.com/itm/111111111", title: "Dr. STONE Vol. 4 English Manga", keyword: "Dr. STONE (manga,English,VIZ) -japanese -omnibus -vhs -dvd -figure -toy", soldPrice: 8, soldCurrency: "USD" },
];
const plan = planSeriesQueue(rows, "Dr. STONE (manga,English,VIZ) -japanese -omnibus -vhs -dvd -figure -toy", line, [], "source-1", "2026-11-28T00:00:00.000Z");
check("one queued (vol 4)", plan.toInsert.length === 1 && plan.toInsert[0].edition_id === "ds-4");
check("queued row is pending check, provisional", plan.toInsert[0].status === "ended_pending_check" && plan.toInsert[0].match_assessment.confidence === "insufficient");
check("queued row records the series search", plan.toInsert[0].original_snapshot.search_basis === "series_language_manga");
check("German vol 6 auto-dismissed", plan.toDismiss.length === 1 && plan.toDismiss[0].row.edition_id === "ds-6");
check("lot and foreign keyword dropped", plan.dropCounts.no_volume === 1 && plan.dropCounts.unexpected_keyword === 1);
check("duplicate item counted once", plan.toInsert.length + plan.toDismiss.length === 2);
check("nothing marked sold", plan.toInsert.every((row) => row.sold_price === undefined && row.sold_at === undefined));

// Focus cap: later volumes are counted, never queued.
const capped = planSeriesQueue(rows, "Dr. STONE (manga,English,VIZ) -japanese -omnibus -vhs -dvd -figure -toy", line, [], "source-1", "2026-11-28T00:00:00.000Z", 3);
check("vols 4 and 6 past a cap of 3 are skipped, not even auto-dismissed", capped.toInsert.length === 0 && capped.toDismiss.length === 0 && capped.dropCounts.outside_focus === 2);
const roomy = planSeriesQueue(rows, "Dr. STONE (manga,English,VIZ) -japanese -omnibus -vhs -dvd -figure -toy", line, [], "source-1", "2026-11-28T00:00:00.000Z", 20);
check("vol 4 inside a cap of 20 is queued", roomy.toInsert.length === 1);

const focus = await import("../lib/seriesVolumeFocus.ts");
check("One Piece capped at 20", focus.seriesVolumeCap("One Piece") === 20 && focus.volumeInFocus("one piece", "20") && !focus.volumeInFocus("One Piece", "21"));
check("other series uncapped", focus.seriesVolumeCap("Naruto") === null && focus.volumeInFocus("Naruto", "72"));
check("early volumes are 1-3", focus.isEarlyVolume("1") && focus.isEarlyVolume(3) && !focus.isEarlyVolume("4") && !focus.isEarlyVolume(null));

console.log(failed ? `\n${failed} failed` : "\nall passed");
process.exit(failed ? 1 : 0);
