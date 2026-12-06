// node --experimental-strip-types scripts/test-series-name-guard.mjs
import { autoDismissReasons, searchableSeriesName, titleNamesSeries } from "../lib/apifyListingIntake.ts";
import { titleVolumeLanguageMangaQuery } from "../lib/apifySoldSearch.ts";
import { seriesSearchQuery } from "../lib/seriesSoldSearch.ts";
const cases = [
  // Lets through by design: every word of the name is present. The "×" search fix stops eBay returning it.
  ["Hunter × Hunter", "Monster Hunter Flash Hunter Volume 8 Manga English", true],
  ["Hunter × Hunter", "Vampire Hunter D Manga Volume 8 Hideyuki Kikuchi DMP SEALED NEW [English]", true],
  ["Hunter × Hunter", "Hunter X Volume 1 English Manga Book by Yoshihiro Togashi", true],
  ["Hunter × Hunter", "Yoshihiro Togashi Hunter x Hunter, Vol. 9 (Paperback)", true],
  ["Baki the Grappler", "NEW Grappler BAKI Vol 1  English Comic Manga", true],
  ["JoJo's Bizarre Adventure", "JoJos Bizarre Adventure: Part 3--Stardust Crusaders, Vol 3", true],
  ["JoJo's Bizarre Adventure", "Jojo Bizarre Adventure Vol 1 English", true],
  ["Demon Slayer: Kimetsu no Yaiba", "Kimetsu no Yaiba Vol 1 English", true],
  ["Demon Slayer: Kimetsu no Yaiba", "Demon Slayer Vol. 1 VIZ", true],
  ["Dr. STONE", "Dr.Stone vol 4 english manga", true],
  ["City Hunter", "Demon City Shinjuku Vol 1 Manga TPB Hideyuki Kikuchi ADV Manga OOP Rare", false],
  ["Astro Boy", "Black Jack Volume 15 Manga Osamu Tezuka Vertical First Print [English]", false],
  ["Dragon Ball", "Splatoon Manga Volumes 1-8: Sankichi Hinodeya", false],
  ["Spy x Family", "SPY×FAMILY Vol 3 English", true],
];
let bad = 0;
for (const [series, title, want] of cases) { const got = titleNamesSeries(title, series); if (got !== want) { bad++; console.log("FAIL", series, "|", title, "got", got); } }
const check = (name, ok) => { if (!ok) { bad++; console.log("FAIL", name); } };
check("× becomes x in the daily phrase", titleVolumeLanguageMangaQuery({ series: "Hunter × Hunter", volume_number: "8", language: "English" }) === "Hunter x Hunter Vol 8 English manga");
check("× becomes x in the series phrase", seriesSearchQuery("Hunter × Hunter", "English", "VIZ Media").startsWith("Hunter x Hunter (manga,English,VIZ)"));
check("searchableSeriesName", searchableSeriesName("SPY×FAMILY") === "SPY x FAMILY");
check("English edition, other series: dismissed", autoDismissReasons({ conflicts: [] }, "Black Jack Volume 15 Manga Osamu Tezuka Vertical", { series: "Astro Boy", language: "English" }).some((r) => /different series/.test(r)));
check("Japanese edition never dismissed by name", autoDismissReasons({ conflicts: [] }, "Shingeki no Kyojin Vol 1 1st print", { series: "Attack on Titan", language: "Japanese" }).length === 0);
check("English edition, right series: kept", autoDismissReasons({ conflicts: [] }, "Golgo 13 Volume 4 The Orbital Hit Manga English", { series: "Golgo 13", language: "English" }).length === 0);
console.log(bad ? `${bad} failed` : "all passed");
process.exit(bad ? 1 : 0);
