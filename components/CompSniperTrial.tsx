"use client";

import { useState } from "react";

// Staff-only CompSniper trial (10 Dec 2026). Read-only: shows what CompSniper
// would add for a few unpriced vol 1-3 books; queues and writes nothing.

type Counts = { returned: number; unusable: number; autoDismissed: number; alreadyInRar: number; wouldQueue: number; bestOfferPricesFound: number };
type Ages = { within90Days: number; days90To365: number; overAYear: number; noDate: number };
type Result = {
  edition: string; keyword?: string; error?: string; totalOnEbay?: number; counts?: Counts; ages?: Ages;
  oldLinkCheck?: Record<string, string>; threeYearHistory?: { rows: number; withListingLink: number; error?: string } | null;
  examples?: Array<{ title: string; price: string; soldOn: string | null; verdict: string }>;
};

export default function CompSniperTrial() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [results, setResults] = useState<Result[] | null>(null);
  const [usage, setUsage] = useState<string>("");

  async function run() {
    setBusy(true); setError(""); setResults(null);
    try {
      const response = await fetch("/api/compsniper-trial", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
      const data = await response.json().catch(() => ({})) as { error?: string; results?: Result[]; usageAfter?: Record<string, unknown> | null };
      if (!response.ok) { setError(data.error ?? `Failed (HTTP ${response.status}).`); return; }
      setResults(data.results ?? []);
      setUsage(data.usageAfter ? JSON.stringify(data.usageAfter) : "");
    } catch {
      setError("Could not be reached.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="price-coverage-batch">
      <h2>CompSniper trial</h2>
      <p className="price-coverage-note">Searches CompSniper for 5 unpriced vol 1–3 books and runs every result through RAR&apos;s own matcher. Nothing is queued or saved. Uses about 25 CompSniper requests. Takes up to a few minutes.</p>
      <button disabled={busy} onClick={() => void run()} type="button">{busy ? "Running trial…" : "Run trial"}</button>
      {error ? <p className="coverage-review-error" role="alert">{error}</p> : null}
      {results ? (
        <div className="compsniper-trial-results">
          {results.map((result) => (
            <details key={result.edition} open>
              <summary><strong>{result.edition}</strong>{result.counts ? ` — ${result.counts.wouldQueue} would go to review, from ${result.counts.returned} sold results` : ""}</summary>
              {result.error ? <p>{result.error}</p> : (
                <>
                  <p>Search: “{result.keyword}”. eBay total: {result.totalOnEbay}.</p>
                  {result.counts ? <p>Unusable {result.counts.unusable} · auto-dismissed {result.counts.autoDismissed} · already in RAR {result.counts.alreadyInRar} · would review {result.counts.wouldQueue} · Best Offer prices found {result.counts.bestOfferPricesFound}</p> : null}
                  {result.ages ? <p>Sold within 90 days {result.ages.within90Days} · 90 days–1 year {result.ages.days90To365} · over a year {result.ages.overAYear}</p> : null}
                  {result.oldLinkCheck && Object.keys(result.oldLinkCheck).length ? <p>Older-than-90-day listings, page still on eBay? {Object.entries(result.oldLinkCheck).map(([id, status]) => `${id}: ${status}`).join(" · ")}</p> : null}
                  {result.threeYearHistory ? <p>3-year history: {result.threeYearHistory.rows} rows, {result.threeYearHistory.withListingLink} with a listing link{result.threeYearHistory.error ? ` (${result.threeYearHistory.error})` : ""}</p> : null}
                  {result.examples?.length ? <ul>{result.examples.map((row, index) => <li key={index}>{row.price} · {row.soldOn?.slice(0, 10) ?? "no date"} · {row.title} — <em>{row.verdict}</em></li>)}</ul> : null}
                </>
              )}
            </details>
          ))}
          {usage ? <p className="price-coverage-note">CompSniper account after the trial: {usage}</p> : null}
        </div>
      ) : null}
    </section>
  );
}
