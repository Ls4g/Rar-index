"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import type { SeriesDue } from "@/lib/seriesSearchSchedule";

// "Search several series" on /price-coverage: tick up to ten series lines and
// run their sold searches in one go. Each line is the same paid search as the
// single-series button (about $0.24, same cooldown and balance reserve). Each
// series is its own request, one after another: a single eBay search can take
// up to three minutes, so running them all in one request hit Vercel's
// 300-second limit (9 Dec 2026). It stops at the first money problem.
// Results land in the sales inbox for a person to approve or deny.

const MAX = 10;
const COST_PER_SEARCH = 0.25;

type LineResult = { series: string; language: string; ok: boolean; label: string; queued: number; alreadySearched: boolean; summary: string };
type BatchResponse = { ok?: true; error?: string; searched?: number; queued?: number; spentUsd?: number; stopped?: string | null; results?: LineResult[] };

const lineId = (line: { key: string; language: string }) => `${line.key}\u0000${line.language}`;

function shortDate(iso: string | null) {
  if (!iso) return "";
  return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

export default function BatchSeriesSalesSearch({ lines }: { lines: SeriesDue[] }) {
  const router = useRouter();
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<BatchResponse | null>(null);
  const [progress, setProgress] = useState("");

  // Due lines first (never-searched, then by size), then the rest by name.
  const ordered = useMemo(() => [...lines].sort((a, b) =>
    Number(b.isDue) - Number(a.isDue) || b.volumes - a.volumes || a.label.localeCompare(b.label)), [lines]);
  const dueCount = ordered.filter((line) => line.isDue).length;

  function toggle(id: string) {
    setPicked((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else if (next.size < MAX) next.add(id);
      return next;
    });
  }

  function tickDue() {
    setPicked(new Set(ordered.filter((line) => line.isDue).slice(0, MAX).map(lineId)));
  }

  async function run() {
    const chosen = ordered.filter((line) => picked.has(lineId(line)));
    if (!chosen.length) return;
    setBusy(true);
    setError("");
    setResult(null);
    const results: LineResult[] = [];
    let spentUsd = 0;
    let stopped: string | null = null;
    const show = () => setResult({
      ok: true,
      results: [...results],
      searched: results.filter((line) => line.ok && !line.alreadySearched).length,
      queued: results.reduce((sum, line) => sum + line.queued, 0),
      spentUsd: Number(spentUsd.toFixed(4)),
      stopped,
    });
    try {
      for (const [index, line] of chosen.entries()) {
        setProgress(`Searching ${index + 1} of ${chosen.length}: ${line.label} (${line.language})… each can take up to 3 minutes.`);
        let status = 0;
        let data: { ok?: boolean; error?: string; label?: string; queued?: number; spentUsd?: number; alreadySearched?: boolean; summary?: string } = {};
        try {
          const response = await fetch("/api/price-coverage", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ action: "find-series-sales", series: line.key, language: line.language }),
          });
          status = response.status;
          data = (await response.json().catch(() => ({}))) as typeof data;
        } catch {
          data = { error: "Could not be reached. Refresh later to see whether it finished." };
        }
        const ok = status >= 200 && status < 300 && Boolean(data.ok);
        if (ok) spentUsd += Number(data.spentUsd ?? 0);
        results.push({
          series: line.key, language: line.language, ok,
          label: data.label ?? line.label, queued: ok ? Number(data.queued ?? 0) : 0,
          alreadySearched: Boolean(data.alreadySearched),
          summary: ok ? (data.summary ?? "") : (data.error ?? `Failed (HTTP ${status || "no response"}).`),
        });
        // 402 (reserve) and 502/503 (Apify or the cost guard unavailable)
        // would fail for every later series too.
        if ([402, 502, 503].includes(status)) { stopped = data.error ?? "Stopped."; show(); break; }
        show();
      }
      setPicked(new Set());
      router.refresh();
    } finally {
      setProgress("");
      setBusy(false);
    }
  }

  return (
    <details className="batch-series-search">
      <summary>Search several series at once <span>{dueCount} due</span></summary>
      <p className="price-coverage-note">
        Tick up to {MAX} series and press once. Each is one eBay sold search (about ${COST_PER_SEARCH.toFixed(2)}). Series that keep turning up sales come due weekly; thin ones monthly. The nightly run also searches up to three due series with 3+ volumes, so you only need this to go faster.
      </p>
      <div className="batch-series-actions">
        <button disabled={busy || !dueCount} onClick={tickDue} type="button">Tick due ({Math.min(dueCount, MAX)})</button>
        {picked.size ? <button disabled={busy} onClick={() => setPicked(new Set())} type="button">Clear</button> : null}
        <button className="is-primary" disabled={busy || !picked.size} onClick={() => void run()} type="button">
          {busy ? `Searching ${picked.size} series…` : `Search ${picked.size || ""} series${picked.size ? ` · up to $${(picked.size * COST_PER_SEARCH).toFixed(2)}` : ""}`}
        </button>
      </div>
      {progress ? <p className="price-coverage-note" role="status">{progress}</p> : null}
      {error ? <p className="coverage-review-error" role="alert">{error}</p> : null}
      {result ? (
        <div className="batch-series-result" role="status">
          <p><strong>{result.queued ?? 0} new listing{result.queued === 1 ? "" : "s"} queued</strong> from {result.searched ?? 0} search{result.searched === 1 ? "" : "es"}{typeof result.spentUsd === "number" && result.spentUsd > 0 ? ` · cost $${result.spentUsd.toFixed(2)}` : ""}. eBay checks them on the next morning run; then they appear in Fast review.</p>
          {result.stopped ? <p className="coverage-review-error">{result.stopped}</p> : null}
          <ul>{(result.results ?? []).map((line) => <li key={`${line.series}-${line.language}`} className={line.ok ? "" : "is-error"}><strong>{line.label}</strong> ({line.language}): {line.alreadySearched ? "searched in the last 12 hours, skipped" : line.ok ? `${line.queued} queued` : line.summary}</li>)}</ul>
        </div>
      ) : null}
      <ol className="batch-series-list">
        {ordered.map((line) => {
          const id = lineId(line);
          const last = line.lastSearchedAt
            ? `Searched ${shortDate(line.lastSearchedAt)} · ${line.lastQueued ?? 0} found`
            : "Never searched";
          return (
            <li key={id} className={line.isDue ? "is-due" : ""}>
              <label>
                <input checked={picked.has(id)} disabled={busy || (!picked.has(id) && picked.size >= MAX)} onChange={() => toggle(id)} type="checkbox" />
                <span className="batch-series-name">{line.label} <small>{line.language} · {line.volumes} vol{line.volumes === 1 ? "" : "s"}</small></span>
                <span className="batch-series-last">{last}</span>
                <span className="batch-series-due">{line.isDue ? "Due" : `Next ${shortDate(line.dueAt)}`}</span>
              </label>
            </li>
          );
        })}
      </ol>
    </details>
  );
}
