import assert from "node:assert/strict";
import { identifyPastedListing, listingLanguage } from "../lib/pastedSaleLinks.ts";
const ed = (id, series, title, volume, language, isbn) => ({ id, series, title, volume_number: volume, language, isbn_13: isbn, publisher: null, format: null, collectible_type: "tankobon" });
const editions = [
  ed("sd2jp", "Sakamoto Days", "SAKAMOTO DAYS vol.2", "2", "Japanese", "9784088826851"),
  ed("sd2en", "Sakamoto Days", "Sakamoto Days, Vol. 2", "2", "English", "9781974736409"),
  ed("sd1en", "Sakamoto Days", "Sakamoto Days, Vol. 1", "1", "English", "9781974736393"),
  ed("aot2jp", "Attack on Titan", "進撃の巨人（２）", "2", "Japanese", "9784063842805"),
  ed("aot2en", "Attack on Titan", "Attack on Titan 2", "2", "English", "9781612620251"),
  ed("ft1en", "Fairy Tail", "Fairy Tail, Vol. 1", "1", "English", "9780345501332"),
  ed("sxf3en", "Spy x Family", "Spy x Family, Vol. 3", "3", "English", "9781974718771"),
  ed("ds1en", "Demon Slayer: Kimetsu no Yaiba", "Demon Slayer: Kimetsu no Yaiba, Vol. 1", "1", "English", "9781974700523"),
];
const id = (title, specs = []) => { const m = identifyPastedListing({ title, itemSpecifics: specs }, editions); return m.kind === "edition" ? m.edition.id : `none:${m.why}`; };
let n = 0; const t = (got, want) => { assert.equal(got, want); n++; };
t(id("Sakamoto Days Vol.2 1st Printing Edition Manga Japan Comic 2021 Yuto Suzuki"), "sd2jp");
t(id("Sakamoto Days Vol. 2 English Manga Viz"), "sd2en");
t(id("Sakamoto Days Volume 1 manga"), "sd1en");
t(id("Some Manga", [{ name: "ISBN", values: ["9784063842805"] }]), "aot2jp");
t(id("進撃の巨人 2巻 初版 諫山創"), "aot2jp");
t(id("Demon Slayer Vol 1 Kimetsu no Yaiba English"), "ds1en");
t(id("Attack on Titan Vol 2 Japanese manga"), "aot2en");
t(id("Random Book Vol 3").startsWith("none:"), true);
t(id("Sakamoto Days Vol 9").startsWith("none:"), true);
t(id("FAIRY TAIL 1"), "ft1en");
t(id("Fairy Tail 1 Hiro Mashima Del Rey manga paperback"), "ft1en");
t(id("Fairy Tail - 1 - English"), "ft1en");
t(id("Spy x Family 3 manga"), "sxf3en");
t(id("Fairy Tail 1-10 manga").startsWith("none:"), true);
t(id("Fairy Tail 1 2 3 manga lot").startsWith("none:"), true);
t(id("Fairy Tail 1 & 2").startsWith("none:"), true);
t(id("Fairy Tail 2006 Del Rey").startsWith("none:"), true);
t(id("Fairy Tail 1 2 3").startsWith("none:"), true);
t(id("Fairy Tail 9").startsWith("none:"), true);
t(listingLanguage({ title: "x", itemSpecifics: [{ name: "Language", values: ["Japanese"] }] }), "Japanese");
console.log(`${n} checks passed.`);
