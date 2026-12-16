// Multi-copy fixed-price listings ("54 sold"): eBay's item record has no
// per-sale price or date, but its purchase history page lists each sale.
// Such findings carry this marker in buying_format so Fast review offers them
// with a purchase-history link; a person records one sale from that page.

export const MULTI_COPY = "MULTI_COPY";

export function isMultiCopyListing(buyingFormat: string | null | undefined) {
  return (buyingFormat ?? "").toUpperCase().includes(MULTI_COPY);
}

/** eBay's public purchase history for a listing, on the same eBay site. */
export function purchaseHistoryUrl(listingUrl: string) {
  try {
    const url = new URL(listingUrl);
    const itemId = url.pathname.match(/\/itm\/(?:[^/]+\/)?(\d{9,})/)?.[1];
    if (!itemId || !/(^|\.)ebay\./i.test(url.hostname)) return null;
    return `https://${url.hostname}/bin/purchaseHistory?item=${itemId}`;
  } catch {
    return null;
  }
}
