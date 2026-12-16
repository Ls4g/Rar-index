import assert from "node:assert/strict";
import { isMultiCopyListing, purchaseHistoryUrl, MULTI_COPY } from "../lib/multiCopyListing.ts";

assert.equal(isMultiCopyListing(`FIXED_PRICE,${MULTI_COPY}`), true);
assert.equal(isMultiCopyListing("FIXED_PRICE,BEST_OFFER"), false);
assert.equal(isMultiCopyListing(null), false);
assert.equal(purchaseHistoryUrl("https://www.ebay.co.uk/itm/127345678901?hash=x"), "https://www.ebay.co.uk/bin/purchaseHistory?item=127345678901");
assert.equal(purchaseHistoryUrl("https://www.ebay.com/itm/Dragon-Ball-Vol-2/127345678901"), "https://www.ebay.com/bin/purchaseHistory?item=127345678901");
assert.equal(purchaseHistoryUrl("https://example.com/itm/127345678901"), null);
assert.equal(purchaseHistoryUrl("not a url"), null);
console.log("multi-copy listing: 7/7 pass");
