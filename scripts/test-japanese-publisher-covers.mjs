import assert from "node:assert/strict";
import { shogakukanBookCode, findAkitaShotenCover, findSquareEnixCover, findShogakukanCover } from "../lib/japanesePublisherCovers.ts";
assert.equal(shogakukanBookCode("9784091224019"), "09122401");
assert.equal(shogakukanBookCode("9784088725093"), null);
const jpeg = new Uint8Array(6000); jpeg[0]=0xff; jpeg[1]=0xd8; jpeg[2]=0xff;
const resp = (status, body, url) => ({ status, ok: status<300, url, text: async()=>body, arrayBuffer: async()=>jpeg.buffer });
const t = (publisher, isbn) => ({ title:null, series:"x", volumeNumber:"1", language:"Japanese", publisher, isbn13: isbn });
// Akita
let r = await findAkitaShotenCover(t("Akita Shoten","9784253202183"), async (u)=> u.includes("/books/") ? resp(200, `<meta property="og:image" content="https://d1x.cloudfront.net/transformed/book_entities/9784253202183/cover-1.jpg/484x.jpg"><title>WORST 第2巻 | 秋田書店</title><p>ISBN 978-4-253-20218-3</p>`, u) : resp(200,"",u));
assert.equal(r.candidates.length, 1); assert.equal(r.candidates[0].matchConfidence, "strong");
r = await findAkitaShotenCover(t("Akita Shoten","9784253054348"), async (u)=>resp(404,"",u)); assert.equal(r.candidates.length, 0);
r = await findAkitaShotenCover(t("Kodansha","9784253202183"), async ()=>{throw new Error("no fetch")}); assert.equal(r.candidates.length, 0);
// Square Enix
r = await findSquareEnixCover(t("Square Enix","9784757546622"), async (u)=>resp(200, `<title>地縛少年 花子くん 1</title><dd>978-4-7575-4662-2</dd>`, u)); assert.equal(r.candidates.length, 1);
r = await findSquareEnixCover(t("Square Enix","9784757546622"), async (u)=>resp(200, `<title>other</title>`, u)); assert.equal(r.candidates.length, 0);
// Shogakukan: print page -> partial; redirect to eBook -> nothing
r = await findShogakukanCover(t("Shogakukan","9784091224019"), async (u)=>resp(200, `<title>今日から俺は！！　1 | 書籍 | 小学館</title>`, u)); assert.equal(r.candidates[0].matchConfidence, "partial");
r = await findShogakukanCover(t("Shogakukan","9784091231512"), async (u)=> u.includes("/books/") ? resp(200, `<title>H2 1 | 電子書籍</title>`, "https://www.shogakukan.co.jp/digital/091231510000d0000000") : resp(200,"",u)); assert.equal(r.candidates.length, 0);
// Variant editions never get an ISBN-addressed cover
r = await findSquareEnixCover({ ...t("Square Enix","9784757546622"), variantName: "Special" }, async ()=>{throw new Error("no fetch")}); assert.equal(r.candidates.length, 0);
console.log("japanese publisher cover checks passed");
