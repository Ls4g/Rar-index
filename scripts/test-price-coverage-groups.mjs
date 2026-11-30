// node --experimental-strip-types scripts/test-price-coverage-groups.mjs
import { groupCoverageBySeries } from "../lib/editionPriceCoverage.ts";
let failed = 0;
const check = (name, ok) => { console.log(`${ok ? "ok  " : "FAIL"} ${name}`); if (!ok) failed += 1; };
const row = (id, series, vol, language, state = "thin", waiting = 0, title = null) => ({
  edition: { id, title: title ?? `${series} ${vol}`, series, volume_number: vol, language, isbn_13: null },
  state, waitingToCheck: waiting, medianPrice: null, currency: null, comparableSales: 0, medianSales: 0,
});
const rows = [
  row("a10", "Dr. STONE", "10", "English"), row("a2", "Dr. STONE", "2", "English", "priced"), row("a1", "dr. stone", "1", "English", "thin", 2),
  row("b1", "Akira", "1", "English"), row("c1", "Attack on Titan", "1", "Japanese"), row("c2", "Attack on Titan", "1", "English"),
  row("x", null, null, "English", "thin", 0, "Death Note Black Edition"),
];
const groups = groupCoverageBySeries(rows, new Map([["dr. stone", "Dr. STONE"]]));
check("case variants share one group", groups.filter((g) => g.key === "dr. stone").length === 1 && groups.find((g) => g.key === "dr. stone").rows.length === 3);
check("group with findings sorts first", groups[0].key === "dr. stone" && groups[0].findings === 2);
check("then A-Z", groups.slice(1).map((g) => g.label).join("|") === "Akira|Attack on Titan|Death Note Black Edition");
check("volumes numeric order 1,2,10", groups[0].rows.map((r) => r.edition.volume_number).join(",") === "1,2,10");
check("priced counted", groups[0].priced === 1 && groups[0].needsWork === 2);
check("languages listed", groups.find((g) => g.key === "attack on titan").languages.join("/") === "English/Japanese");
check("no-series edition gets its own group", groups.some((g) => g.key.startsWith("title:")));
check("every row placed once", groups.reduce((n, g) => n + g.rows.length, 0) === rows.length);
console.log(failed ? `\n${failed} failed` : "\nall passed"); process.exit(failed ? 1 : 0);
