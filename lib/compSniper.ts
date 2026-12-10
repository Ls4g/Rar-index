// CompSniper (api.compsniper.com) -- a TRIAL source only (10 Dec 2026).
//
// It returns eBay sold rows in the same shape RAR already reads from Apify
// (itemId, url, title, soldPrice, soldCurrency, endedAt ...), so the existing
// matcher can judge them, plus the real accepted Best Offer price. Its
// 3-year history endpoint (/v1/research/sold) returns prices and dates but no
// listing links, so under RAR's evidence rules it can never become a verified
// sale: it is market context only.
//
// Like Apify, CompSniper reads eBay with signed-in access. It is part of the
// "use until January, then switch off before approaching eBay" plan.
//
// The key comes from COMPSNIPER_API_KEY and is never sent to the browser.

import type { ApifyEbayRow } from "./apifyListingIntake.ts";

const BASE = "https://api.compsniper.com";

export class CompSniperError extends Error {
  status: number;
  code: string | null;
  constructor(message: string, status: number, code: string | null) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

/**
 * The key, or null. A key is one "cs_live_..." / "cs_test_..." token; anything
 * else (10 Dec 2026: the whole setup prompt had been pasted into the variable)
 * is refused rather than sent, so a bad value can never end up in a header --
 * or, through a header error, on screen.
 */
export function compSniperKey(): string | null {
  const value = process.env.COMPSNIPER_API_KEY?.trim();
  return value && /^cs_(?:live|test)_[A-Za-z0-9]+$/.test(value) ? value : null;
}

export function compSniperKeyProblem(): string | null {
  const value = process.env.COMPSNIPER_API_KEY?.trim();
  if (!value) return "COMPSNIPER_API_KEY is not set in Vercel.";
  return compSniperKey() ? null : "COMPSNIPER_API_KEY in Vercel is not a single CompSniper key (it should be just cs_live_ followed by letters and numbers, nothing else).";
}

async function call<T>(path: string, params: Record<string, string | number | boolean>, key: string, attempts = 2): Promise<{ data: T; remaining: string | null }> {
  const url = new URL(path, BASE);
  for (const [name, value] of Object.entries(params)) url.searchParams.set(name, String(value));
  for (let attempt = 1; ; attempt += 1) {
    let response: Response;
    try {
      response = await fetch(url, {
        headers: { Authorization: `Bearer ${key}`, Accept: "application/json" },
        cache: "no-store",
        signal: AbortSignal.timeout(55_000),
      });
    } catch {
      // A network or header error can quote the request headers; never pass it on.
      throw new CompSniperError(`CompSniper ${path} could not be reached.`, 0, null);
    }
    const body = await response.json().catch(() => null) as Record<string, unknown> | null;
    if (response.ok) return { data: body as T, remaining: response.headers.get("X-Usage-Remaining") };
    const code = typeof body?.error === "string" ? body.error : typeof body?.code === "string" ? body.code : null;
    // Retry only the "busy" answers, after their Retry-After; never quota or bad params.
    if ((response.status === 503 || (response.status === 429 && code !== "quota_exceeded")) && attempt < attempts) {
      const wait = Math.min(10, Number(response.headers.get("Retry-After") ?? 3) || 3);
      await new Promise((resolve) => setTimeout(resolve, wait * 1000));
      continue;
    }
    throw new CompSniperError(`CompSniper ${path} answered ${response.status}${code ? ` (${code})` : ""}.`, response.status, code);
  }
}

export type CompSniperSoldRow = ApifyEbayRow & {
  bestOfferAccepted?: boolean | null;
  acceptedOfferPrice?: string | null;
  acceptedOfferPriceCurrency?: string | null;
  totalPrice?: string | null;
};

export async function compSniperSold(keyword: string, key: string, ebaySite = "ebay.com") {
  const { data, remaining } = await call<{ items?: CompSniperSoldRow[]; totalResults?: number; matchQuality?: string; summary?: Record<string, unknown> | null }>(
    "/v1/scrape",
    // relevance=false: CompSniper's clean-up is tuned for products (phones,
    // shoes); RAR's own matcher decides what is the right book.
    { keyword, ebaySite, sold: true, count: 240, relevance: false, bestOfferPrice: true },
    key,
  );
  const rows = (data.items ?? []).map((row) => ({
    ...row,
    keyword,
    // RAR's intake reads isBestOfferAccepted; CompSniper calls it bestOfferAccepted.
    isBestOfferAccepted: row.isBestOfferAccepted ?? row.bestOfferAccepted ?? null,
  }));
  return { rows, totalResults: data.totalResults ?? rows.length, remaining };
}

export async function compSniperHistory(keyword: string, key: string, startDate: string, endDate: string, page = 1) {
  const { data, remaining } = await call<Record<string, unknown>>(
    "/v1/research/sold",
    { keyword, startDate, endDate, limit: 50, page, sort: "lastSoldDescending" },
    key,
  );
  // The reference does not name the list field; take the first array of objects.
  const rows = (Object.values(data).find((value) => Array.isArray(value) && value.every((entry) => entry && typeof entry === "object")) ?? []) as Array<Record<string, unknown>>;
  return { rows, remaining };
}

const text = (value: unknown) => (typeof value === "string" ? value : typeof value === "number" ? String(value) : null);

/** A 3-year history row in the shape RAR's intake reads, or null when it is an aggregate or lacks what a sale needs. */
export function historyRowAsSold(row: Record<string, unknown>, keyword: string): CompSniperSoldRow | null {
  if (row.recordType && row.recordType !== "single_unit_listing") return null;
  const url = text(row.url) ?? text(row.itemUrl) ?? text(row.listingUrl);
  const itemId = text(row.itemId) ?? url?.match(/\/itm\/(?:[^/]+\/)?(\d{9,15})/)?.[1] ?? null;
  const title = text(row.title) ?? text(row.itemTitle) ?? text(row.name);
  const soldDate = text(row.soldDate) ?? text(row.lastSoldDate) ?? text(row.endedAt);
  return {
    itemId, url, title, keyword,
    endedAt: soldDate,
    soldPrice: text(row.soldPrice) ?? text(row.averageSoldPrice),
    soldCurrency: text(row.currency) ?? text(row.displayCurrency) ?? "USD",
    listingType: text(row.listingType) ?? text(row.buyingFormat) ?? null,
  };
}

/** Whether eBay still serves an old listing's page, via CompSniper's item lookup (1 request each). */
export async function compSniperItemStillListed(itemId: string, key: string): Promise<"sold" | "ended" | "active" | "gone" | "error"> {
  try {
    const { data } = await call<{ status?: string }>("/v1/items/details", { itemId }, key, 1);
    return data.status === "sold" || data.status === "ended" || data.status === "active" ? data.status : "error";
  } catch (error) {
    if (error instanceof CompSniperError && error.status === 404) return "gone";
    return "error";
  }
}

export async function compSniperUsage(key: string) {
  try {
    const { data } = await call<Record<string, unknown>>("/v1/account/usage", {}, key, 1);
    return data;
  } catch {
    return null;
  }
}
