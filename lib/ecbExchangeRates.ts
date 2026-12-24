import type { SupabaseClient } from "@supabase/supabase-js";

export const ECB_CURRENCIES = ["USD", "GBP", "CAD"] as const;
export const ECB_DATA_URL = "https://data-api.ecb.europa.eu/service/data/EXR/D.USD+GBP+CAD.EUR.SP00.A";
export const EARLIEST_RATE_DATE = "2025-11-10";

export type EcbRateRow = {
  rate_date: string;
  currency: (typeof ECB_CURRENCIES)[number];
  rate_per_eur: number;
  source_name: string;
  source_series: string;
  source_url: string;
  retrieved_at: string;
};

export function parseEcbRatesCsv(csv: string, retrievedAt = new Date().toISOString()): EcbRateRow[] {
  if (!csv.startsWith("KEY,FREQ,CURRENCY,") || !csv.includes("TIME_PERIOD,OBS_VALUE")) {
    throw new Error("ECB returned an unexpected CSV format.");
  }

  const rows = new Map<string, EcbRateRow>();
  for (const line of csv.split(/\r?\n/).slice(1)) {
    // All fields needed for the rate precede the descriptive CSV columns,
    // which can contain quoted commas. Reject anything outside the three
    // specific daily EUR reference series RAR uses.
    const match = line.match(/^EXR\.D\.(USD|GBP|CAD)\.EUR\.SP00\.A,D,\1,EUR,SP00,A,(\d{4}-\d{2}-\d{2}),(\d+(?:\.\d+)?)(?:,|\r?$)/);
    if (!match) continue;
    const currency = match[1] as EcbRateRow["currency"];
    const value = Number(match[3]);
    if (!Number.isFinite(value) || value <= 0) continue;
    const series = `EXR.D.${currency}.EUR.SP00.A`;
    rows.set(`${match[2]}:${currency}`, {
      rate_date: match[2], currency, rate_per_eur: value,
      source_name: "European Central Bank", source_series: series,
      source_url: `https://data-api.ecb.europa.eu/service/data/EXR/D.${currency}.EUR.SP00.A`,
      retrieved_at: retrievedAt,
    });
  }

  const result = [...rows.values()];
  if (ECB_CURRENCIES.some((currency) => !result.some((row) => row.currency === currency))) {
    throw new Error("ECB response did not contain all required currencies.");
  }
  return result;
}

export async function fetchEcbRates(startDate: string, endDate?: string): Promise<EcbRateRow[]> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate) || (endDate && !/^\d{4}-\d{2}-\d{2}$/.test(endDate))) {
    throw new Error("ECB rate dates must use YYYY-MM-DD.");
  }
  const url = new URL(ECB_DATA_URL);
  url.searchParams.set("startPeriod", startDate);
  if (endDate) url.searchParams.set("endPeriod", endDate);
  url.searchParams.set("format", "csvdata");
  // The ECB API stopped answering RAR's server (every run 16-23 Dec 2026 timed
  // out) while the same URL works from a browser. One bounded try at the ECB,
  // then the same reference rates via Frankfurter (below), so the job fits in
  // its 60s limit and a slow ECB does not cost the day's rates.
  try {
    const response = await fetch(url, {
      headers: { Accept: "text/csv", "User-Agent": "RAR-Index/1.0 (daily ECB reference-rate refresh)" },
      cache: "no-store", signal: AbortSignal.timeout(15_000),
    });
    if (!response.ok) throw new Error(`ECB rate request failed with HTTP ${response.status}.`);
    return parseEcbRatesCsv(await response.text());
  } catch (ecbError) {
    try {
      return await fetchFrankfurterRates(startDate, endDate);
    } catch (fallbackError) {
      const ecb = ecbError instanceof Error ? ecbError.message : "ECB rate request failed.";
      const fallback = fallbackError instanceof Error ? fallbackError.message : "fallback failed";
      throw new Error(`${ecb} Frankfurter fallback also failed: ${fallback}`);
    }
  }
}

// Frankfurter (api.frankfurter.dev) republishes the ECB's daily euro
// reference rates unchanged; checked 24 Dec 2026, its 15-22 Dec values were
// identical to the ECB's own. Rows are labelled as coming through it, so the
// source stays visible.
export const FRANKFURTER_URL = "https://api.frankfurter.dev/v1";

export function parseFrankfurterRates(payload: unknown, retrievedAt = new Date().toISOString()): EcbRateRow[] {
  const body = payload as { base?: unknown; rates?: unknown };
  if (body?.base !== "EUR" || !body.rates || typeof body.rates !== "object") {
    throw new Error("Frankfurter returned an unexpected format.");
  }
  const rows: EcbRateRow[] = [];
  for (const [date, values] of Object.entries(body.rates as Record<string, unknown>)) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !values || typeof values !== "object") continue;
    for (const currency of ECB_CURRENCIES) {
      const value = Number((values as Record<string, unknown>)[currency]);
      if (!Number.isFinite(value) || value <= 0) continue;
      rows.push({
        rate_date: date, currency, rate_per_eur: value,
        source_name: "European Central Bank (via Frankfurter)", source_series: `EXR.D.${currency}.EUR.SP00.A`,
        source_url: `${FRANKFURTER_URL}/${date}?base=EUR&symbols=${currency}`,
        retrieved_at: retrievedAt,
      });
    }
  }
  if (ECB_CURRENCIES.some((currency) => !rows.some((row) => row.currency === currency))) {
    throw new Error("Frankfurter response did not contain all required currencies.");
  }
  return rows;
}

export async function fetchFrankfurterRates(startDate: string, endDate?: string): Promise<EcbRateRow[]> {
  const url = `${FRANKFURTER_URL}/${startDate}..${endDate ?? ""}?base=EUR&symbols=${ECB_CURRENCIES.join(",")}`;
  const response = await fetch(url, {
    headers: { Accept: "application/json", "User-Agent": "RAR-Index/1.0 (daily ECB reference-rate refresh)" },
    cache: "no-store", signal: AbortSignal.timeout(20_000),
  });
  if (!response.ok) throw new Error(`Frankfurter request failed with HTTP ${response.status}.`);
  return parseFrankfurterRates(await response.json());
}

export async function upsertEcbRates(admin: SupabaseClient, rows: EcbRateRow[]): Promise<number> {
  for (let offset = 0; offset < rows.length; offset += 200) {
    const { error } = await admin.from("exchange_rates").upsert(rows.slice(offset, offset + 200), { onConflict: "rate_date,currency" });
    if (error) throw new Error(`Could not save ECB rates: ${error.message}`);
  }
  return rows.length;
}
