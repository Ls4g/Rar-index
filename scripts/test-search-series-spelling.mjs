// node --experimental-strip-types scripts/test-search-series-spelling.mjs
// eBay drops "×", so "Hunter × Hunter" must be searched as "Hunter x Hunter".
import { searchableSeriesName } from "../lib/apifyListingIntake.ts";
import { titleVolumeLanguageMangaQuery } from "../lib/apifySoldSearch.ts";
import { seriesSearchQuery } from "../lib/seriesSoldSearch.ts";

let bad = 0;
const check = (name, ok) => { console.log(`${ok ? "ok  " : "FAIL"} ${name}`); if (!ok) bad++; };
check("× becomes x in the daily phrase", titleVolumeLanguageMangaQuery({ series: "Hunter × Hunter", volume_number: "8", language: "English" }) === "Hunter x Hunter Vol 8 English manga");
check("× becomes x in the series phrase", seriesSearchQuery("Hunter × Hunter", "English", "VIZ Media").startsWith("Hunter x Hunter (manga,English,VIZ)"));
check("no spaces around × still spaced", searchableSeriesName("SPY×FAMILY") === "SPY x FAMILY");
check("names without × unchanged", searchableSeriesName("Dr. STONE") === "Dr. STONE");
console.log(bad ? `${bad} failed` : "all passed");
process.exit(bad ? 1 : 0);
