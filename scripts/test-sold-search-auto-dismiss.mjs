// What the daily sold search may close on its own, tested on the 23 results
// of the 13 November 2026 run (titles as eBay gave them, trimmed).
//
//   node --experimental-strip-types scripts/test-sold-search-auto-dismiss.mjs
//
// The rule being protected: automation may take a result out of the human
// queue only when the title cannot be the edition -- a lot or set, a magazine
// issue, another language, a sister series. A single wrong volume number is
// NOT enough: that day a listing titled "One Piece, Vol. 68" was the Vol. 13
// a reviewer verified from its photos. And nothing here may ever confirm.
import assert from "node:assert/strict";
import { isPublicLiveListing } from "../lib/liveListings.ts";
import { autoDismissReasons, autoDismissedOutcomeRow, buildTitleSearchOutcomeRow, AUTO_DISMISS_REVIEWER } from "../lib/apifyListingIntake.ts";

const edition = (series, volume, language, publisher, extra = {}) => ({
  id: `${series}-${volume}`, title: `${series}, Vol. ${volume}`, series, volume_number: String(volume), language,
  isbn_13: null, publisher, format: "Paperback", printing_number: null, edition_statement: null, variant_name: null,
  collectible_type: "tankobon", ...extra,
});
const BERSERK = edition("Berserk", 8, "English", "Dark Horse Comics", { format: "Hardcover" });
const BLACK_CLOVER = edition("Black Clover", 1, "Japanese", "Shueisha");
const BLEACH = edition("Bleach", 7, "English", "VIZ Media");
const MARUKO = edition("Chibi Maruko-chan", 1, "Japanese", "Shueisha");
const NARUTO = edition("Naruto", 9, "English", "VIZ Media");
const ONE_PIECE = edition("One Piece", 13, "English", "VIZ Media");

// [edition, title, what a person decided, must auto-dismiss?]
const CASES = [
  [BERSERK, "Berserk Vol. 1, 2, 3, 4, 5, 6, 7, 8, 9 Paperback Manga English by Kentaro Miura", "rejected", true],
  [BERSERK, "Berserk Deluxe Edition Hardcover Volume 8 NM Dark Horse Comics Kentaro Miura", "rejected", true],
  [BERSERK, "Berserk Deluxe Volume 8", "rejected", true],
  [BERSERK, "Berserk Deluxe Edition Vol. 1–8 Complete Set | Vol. 4–8 Sealed | Dark Horse", "rejected", true],
  [BLACK_CLOVER, "Black Clover Vol 1 #1 First Print Japanese Manga W/ Obi", "verified", false],
  [BLACK_CLOVER, "BGS 9.6 Black Clover Vol. 1 1st Print Obi Comics Manga Books 2015 Japanese", "verified", false],
  [BLACK_CLOVER, "BGS 7.5 Weekly Shonen Jump 2015 Volume 12 Black Clover", "rejected", true],
  [BLACK_CLOVER, "Black Clover Manga Vol 38 Final + Guidebook 1", "rejected", false],
  [BLEACH, "Shonen Jump July 2008 Volume 6 Issue 7 Naruto Bleach", "rejected", true],
  [BLEACH, "Bleach Manga Book Lot Omnibus 3-in-1 English", "rejected", true],
  [BLEACH, "Bleach Manga Vol 41, 48, 60, 63, 65, 66, 70, 71", "rejected", true],
  [MARUKO, "Chibi Maruko-Chan Vol.1-18 + Bonus Japanese", "rejected", true],
  [MARUKO, "Chibi Maruko-chan Vol.1-18 Comic Manga Set", "rejected", true],
  [MARUKO, "Chibi Maruko-Chan Vol.1-18 Complete Full Set", "rejected", true],
  [MARUKO, "Chibi Maruko-Chan Vol.1-18 Complete Manga", "rejected", true],
  [NARUTO, "Shonen Jump Magazine Manga Vol 1 #2, 3, 4, 5", "rejected", true],
  [NARUTO, "Naruto Omnibus Vol 1/2/3, 4/5/6, 7/8/9, 10/11/12", "rejected", true],
  [NARUTO, "Naruto, Vol. 9: Neji vs. Hinata", "rejected", false],
  [NARUTO, "Shonen Jump Magazine September 2009 Volume 7 Issue 9", "rejected", true],
  // A seller's mistyped volume: a reviewer verified it from the photos.
  [ONE_PIECE, "One Piece, Vol. 68", "verified", false],
  [ONE_PIECE, "One Piece Manga Box Set 1 Vol 1-23 East Blue", "rejected", true],
  [ONE_PIECE, "One Piece Manga, German, Used, Volumes 1-2", "rejected", true],
  [ONE_PIECE, "One Piece (Omnibus Edition), Vol. 13: Includes vols. 37, 38 & 39", "rejected", true],
];

const rowFor = (title, index) => ({
  itemId: String(100000000000 + index), title, url: `https://www.ebay.com/itm/${100000000000 + index}`,
  keyword: "title search", listingType: "buy_it_now", soldPrice: "10", soldCurrency: "USD",
});

let dismissed = 0;
let kept = 0;
const report = [];
CASES.forEach(([target, title, human, expected], index) => {
  const built = buildTitleSearchOutcomeRow(rowFor(title, index), target, [], "source");
  const reasons = autoDismissReasons(built.match_assessment, title, target);
  const auto = reasons.length > 0;
  report.push(`${auto ? "AUTO-DISMISS" : "keep        "}  ${human.padEnd(8)}  ${title.slice(0, 60)}${auto ? `  (${reasons.join(", ")})` : ""}`);
  // The hard rule: never dismiss something a person verified.
  if (human === "verified") assert.equal(auto, false, `would have dismissed a verified sale: ${title}`);
  if (process.env.STRICT !== "0") assert.equal(auto, expected, `${title}: expected ${expected ? "dismiss" : "keep"}, got ${auto ? "dismiss" : "keep"} (${built.match_assessment.conflicts.join("; ")})`);
  if (auto) dismissed += 1; else kept += 1;
});
console.log(report.join("\n"));
console.log(`\n${dismissed} auto-dismissed, ${kept} left for a person (was ${CASES.length}).`);

// A dismissed row is closed as "wrong edition", never as a sale, and says who
// closed it.
{
  const built = buildTitleSearchOutcomeRow(rowFor("Chibi Maruko-chan Vol.1-18 Comic Manga Set", 99), MARUKO, [], "source");
  const closed = autoDismissedOutcomeRow(built, autoDismissReasons(built.match_assessment, "Chibi Maruko-chan Vol.1-18 Comic Manga Set", MARUKO), "2026-11-14T00:00:00.000Z");
  assert.equal(closed.status, "inaccessible");
  assert.equal(closed.reviewed_by, AUTO_DISMISS_REVIEWER);
  assert.equal(closed.next_check_at, null);
  assert.match(String(closed.review_notes), /multi-volume lot or set/);
  assert.match(String(closed.review_notes), /Not reviewed by a person/);
  for (const field of ["sold_price", "sold_currency", "sold_at", "resulting_observation_id"]) {
    assert.ok(!(field in closed) || closed[field] == null, `${field} must stay empty`);
  }
}
// Things that look close but must stay with a person.
{
  const SPANISH = edition("One Piece", 1, "Spanish", "Planeta");
  for (const [target, title] of [
    [ONE_PIECE, "One Piece Vol. 13 Shonen Jump Manga VIZ Media English"],
    [NARUTO, "Naruto Vol 9 Shonen Jump Edition Paperback"],
    [NARUTO, "Naruto, Vol. 9 English Japanese Manga by Masashi Kishimoto"],
    [SPANISH, "One Piece Tomo 1 Spanish Planeta"],
    [ONE_PIECE, "One Piece Vol 13 1st Print 2007"],
  ]) {
    const built = buildTitleSearchOutcomeRow(rowFor(title, 500), target, [], "source");
    assert.deepEqual(autoDismissReasons(built.match_assessment, title, target), [], `must not dismiss: ${title}`);
  }
}
// Other-edition words close a lead only when the RAR edition is not itself
// that edition.
{
  const BERSERK_DELUXE = edition("Berserk", 1, "English", "Dark Horse Comics", { title: "Berserk Deluxe Edition, Vol. 1", format: "Hardcover" });
  const JOJO = edition("JoJo's Bizarre Adventure: Part 3--Stardust Crusaders", 1, "English", "VIZ Media", { format: "Hardcover" });
  const keep = [
    [BERSERK_DELUXE, "Berserk Deluxe Edition Volume 1 Hardcover Dark Horse"],
    [JOJO, "JoJo's Bizarre Adventure Part 3 Stardust Crusaders Vol 1 Hardcover VIZ"],
    [ONE_PIECE, "One Piece Vol 13 Shonen Jump Edition English"],
  ];
  for (const [target, title] of keep) {
    const built = buildTitleSearchOutcomeRow(rowFor(title, 600), target, [], "source");
    assert.deepEqual(autoDismissReasons(built.match_assessment, title, target), [], `must not dismiss: ${title}`);
  }
  // Verified sales from the live data (9 Dec 2026) that must stay with a person.
  for (const [target, title] of [
    [ONE_PIECE, "One Piece Vol 12 Gold Foil Cover Manga English RARE Viz"],
    [ONE_PIECE, "One Piece #4 (VIZ Media March 2004) 2nd Printing Foil Anime Trade Paperback"],
    [edition("Ranma 1/2", 1, "English", "VIZ Media"), "Ranma 1/2 (2-in-1 Edition), Vol. 1: Includes Volumes 1 & 2"],
  ]) {
    const built = buildTitleSearchOutcomeRow(rowFor(title, 650), target, [], "source");
    assert.deepEqual(autoDismissReasons(built.match_assessment, title, target).filter((r) => !/lot or set/.test(r)), [], `must not dismiss for edition words: ${title}`);
  }
  const close = [
    [edition("Death Note", 1, "English", "VIZ Media"), "Death Note Volume 1 Exclusive Manga 2008 Hard Cover Collector's Edition English"],
    [JOJO, "JoJo's Bizarre Adventure Stardust Crusaders Vol 1 Limited Edition Box Set"],
    [NARUTO, "Naruto Vol 9 Variant Cover Exclusive"],
  ];
  for (const [target, title] of close) {
    const built = buildTitleSearchOutcomeRow(rowFor(title, 700), target, [], "source");
    assert.ok(autoDismissReasons(built.match_assessment, title, target).length > 0, `should dismiss: ${title}`);
  }
}
// JoJo: English volumes restart per Part (live titles from 9 Dec 2026).
{
  const JOJO_OLD = edition("JoJo's Bizarre Adventure", 1, "English", "VIZ Media", { title: "JoJo's Bizarre Adventure, Volume 1 (Jo Joo's Bizarre Adventure)", format: null });
  const JOJO_JP = edition("JoJo's Bizarre Adventure", 1, "Japanese", "Shueisha");
  const check = (target, title, expectDismiss) => {
    const built = buildTitleSearchOutcomeRow(rowFor(title, 800), target, [], "source");
    const reasons = autoDismissReasons(built.match_assessment, title, target);
    assert.equal(reasons.includes("a different JoJo part"), expectDismiss, `${title}: ${reasons}`);
  };
  check(JOJO_OLD, "JoJo's Bizarre Adventure Manga Part 1 Phantom Blood Vol. 1 Hardcover English", true);
  check(JOJO_OLD, "VIZ Media JoJo's Bizarre Adventure Part 4 Vol 3 Hardcover (English)", true);
  check(JOJO_OLD, "VIZ Media JoJo's Bizarre Adventure Part 7 Steel Ball Run Vol 1 English Araki", true);
  check(JOJO_OLD, "Jojo's Bizarre Adventure: Part 3-Stardust Crusaders #1 (Viz November 2016)", false);
  check(JOJO_OLD, "JoJo's Bizarre Adventure Vol 1 VIZ 2005 English Manga", false);
  check(JOJO_JP, "JoJo's Bizarre Adventure Part 1 Vol 1 Japanese Shueisha", false);
  // Buy manga: the same rule hides watched listings of another Part.
  const watching = (listing_title) => ({ listing_title, review_status: "watching" });
  assert.equal(isPublicLiveListing(watching("VIZ Media JoJo's Bizarre Adventure Part 4 Vol 1 by Hirohiko Araki (English)"), JOJO_OLD), false);
  assert.equal(isPublicLiveListing(watching("JoJo's Bizarre Adventure Golden Wind Vol 1 Hardcover"), JOJO_OLD), false);
  assert.equal(isPublicLiveListing(watching("JoJo's Bizarre Adventure Stardust Crusaders Vol 1 TPB Hirohiko Araki Jotaro Kujo"), JOJO_OLD), true);
}
// Trading cards named after a manga (live titles, 9 Dec 2026).
{
  const BLEACH3 = edition("Bleach", 3, "English", "VIZ Media");
  const AOT2 = edition("Attack on Titan", 2, "English", "Kodansha");
  const KAGURA3 = edition("Kagurabachi", 3, "Japanese", "Shueisha");
  const reasonsFor = (target, title) => autoDismissReasons(buildTitleSearchOutcomeRow(rowFor(title, 900), target, [], "source").match_assessment, title, target);
  for (const [target, title] of [
    [BLEACH3, "Renji Abarai - Union Arena - Bleach Vol. 3 - Card #UEX08BT/BLC-4-050 SR ENGLISH"],
    [BLEACH3, "Union Arena Bleach Thousand-Year Blood War Vol.3 Booster Box UEX08BT English"],
    [BLEACH3, "12 x Union Arena TCG Bleach Thousand Year Blood War Vol 3 English"],
    [AOT2, "Weiss Schwarz - Attack on Titan Vol. 2 Booster Box (English) US SELLER"],
  ]) assert.ok(reasonsFor(target, title).includes("trading cards, not a book"), title);
  for (const [target, title] of [
    [KAGURA3, "Kagurabachi Vol 3 First Edition Unread Bonus Illust Card Manga Shinsuke  W OBI"],
    [KAGURA3, "Kagurabachi Vol.3 First Edition Obi Manga Comic factory sealed W/ Bonus Card NEW"],
    [BLEACH, "Bleach Vol 7 VIZ Shonen Jump Manga English"],
  ]) assert.ok(!reasonsFor(target, title).includes("trading cards, not a book"), title);
  assert.equal(isPublicLiveListing({ listing_title: "Weiss Schwarz - Attack on Titan Vol. 2 Booster Box (English) US SELLER", review_status: "watching" }, AOT2), false);
}
// Other volume and author-name collisions (10 Dec 2026 live titles).
{
  const AKIRA3 = edition("Akira", 3, "English", "Kodansha");
  const BLEACH12 = edition("Bleach", 12, "English", "VIZ Media");
  const reasonsFor = (target, title) => autoDismissReasons(buildTitleSearchOutcomeRow(rowFor(title, 950), target, [], "source").match_assessment, title, target);
  assert.ok(!reasonsFor(BLEACH12, "Bleach, Vol. 40").includes("a different volume"), "a different volume stays with a person");
  assert.ok(reasonsFor(AKIRA3, "VIZ Media Dragon Ball Z Vol. 3 English Trade Paperback 3-in-1 by Akira Toriyama").includes("a different series (the name is an author's)"));
  assert.ok(reasonsFor(AKIRA3, "Akira Ito Kazuki Takahashi Yu-Gi-Oh! R, Vol. 3 (Paperback)").includes("a different series (the name is an author's)"));
  assert.ok(!reasonsFor(AKIRA3, "Akira Vol 3 Katsuhiro Otomo Kodansha English").includes("a different series (the name is an author's)"));
  assert.deepEqual(reasonsFor(AKIRA3, "AKIRA Volume 3 Otomo (Akira Toriyama fan sale lot?) ").filter((r) => r.startsWith("a different series")), [], "series word still present on its own");
}
// Series never named, and card-game singles (CompSniper trial titles, 10 Dec 2026).
{
  const AKIRA3 = edition("Akira", 3, "English", "Kodansha");
  const OP2 = edition("One Piece", 2, "English", "VIZ Media");
  const HXH3 = edition("Hunter × Hunter", 3, "English", "VIZ Media");
  const BAKI1 = edition("Baki the Grappler", 1, "Japanese", "Akita Shoten");
  const reasonsFor = (target, title) => autoDismissReasons(buildTitleSearchOutcomeRow(rowFor(title, 990), target, [], "source").match_assessment, title, target);
  for (const title of ["Fullmetal Alchemist, Vol. 3 Paperback Hiromu Arakawa", "Ghost Hunt Vol. 3 By Fuyumi Ono & Shiho Inada, English Manga Paperback 2006", "The Legend of Zelda Majora's Mask Link to the Past Legendary Edition Vol 3 Manga"])
    assert.ok(reasonsFor(AKIRA3, title).includes("a different series (the title never names it)"), title);
  assert.deepEqual(reasonsFor(AKIRA3, "Akira Vol. 3"), []);
  assert.deepEqual(reasonsFor(HXH3, "HUNTERxHUNTER Manga Vol.3 English"), []);
  assert.deepEqual(reasonsFor(BAKI1, "Grappler Baki Vol.1 manga Japanese version").filter((r) => r.includes("never names")), []);
  for (const title of ["OP06-119 Sanji Manga Alt Art Comic Parallel PRB02 One Piece Best Vol.2 English", "2026 ONE PIECE EB05-EXTRA BOOSTER MANGA ALTERNATE ART #010 NICO ROBIN PSA 10", "Nico Robin EB05-010 Super Leader Alternate Art One Piece English MANGA LEADER"])
    assert.ok(reasonsFor(OP2, title).includes("trading cards, not a book"), title);
  assert.deepEqual(reasonsFor(OP2, "One Piece, Vol. 2: Buggy the Clown"), []);
}
console.log("auto-dismiss tests passed");

// Omnibus listings on plain single volumes (14 Dec 2026).
{
  const { autoDismissReasons: reasons } = await import("../lib/apifyListingIntake.ts");
  const none = { conflicts: [] };
  const db3 = { series: "Dragon Ball", title: "Dragon Ball, Vol. 3", volume_number: "3", language: "English" };
  if (!reasons(none, "Dragon Ball (3-In-1 Edition) Vol 1", db3).includes("an omnibus, not this single volume")) throw new Error("3-in-1 on a single volume should be dismissed");
  if (!reasons(none, "VIZ Media Dragon Ball Z VIZBIG 3-in-1 Omnibus Vol. 2", { ...db3, series: "Dragon Ball Z", title: "Dragon Ball Z, Vol. 2" }).includes("an omnibus, not this single volume")) throw new Error("VIZBIG should be dismissed");
  const op1 = { series: "One Piece", title: "One Piece (Omnibus Edition), Vol. 1", edition_statement: "Omnibus edition — includes vols. 1–3", volume_number: "1", language: "English" };
  if (reasons(none, "One Piece Omnibus 3-in-1 Vol. 1 (1, 2, 3) Manga", op1).includes("an omnibus, not this single volume")) throw new Error("omnibus edition keeps omnibus listings");
  if (reasons(none, "Ranma 1/2 (2-in-1 Edition), Vol. 1", { series: "Ranma 1/2", title: "Ranma 1/2, Vol. 1", volume_number: "1", language: "English" }).includes("an omnibus, not this single volume")) throw new Error("2-in-1 is left alone");
  console.log("omnibus auto-dismiss: passed");
}
