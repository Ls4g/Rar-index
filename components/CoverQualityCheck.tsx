"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";

export type QualityCover = {
  editionId: string;
  series: string | null;
  title: string | null;
  volumeNumber: string | null;
  publisher: string | null;
  language: string | null;
  coverImageUrl: string;
};

type Measured = QualityCover & { width: number; height: number; failed: boolean };

// Width options. 350px is the default: staff judged covers above it fine by
// eye on 28 Nov 2026. 500px is the bar for staying sharp in the big In hand
// view on a high-DPI screen.
const THRESHOLDS = [300, 350, 400, 500] as const;

function measure(url: string): Promise<{ width: number; height: number; failed: boolean }> {
  return new Promise((resolve) => {
    const img = new Image();
    img.referrerPolicy = "no-referrer";
    const timer = window.setTimeout(() => resolve({ width: 0, height: 0, failed: true }), 20000);
    img.onload = () => { window.clearTimeout(timer); resolve({ width: img.naturalWidth, height: img.naturalHeight, failed: !img.naturalWidth }); };
    img.onerror = () => { window.clearTimeout(timer); resolve({ width: 0, height: 0, failed: true }); };
    img.src = url;
  });
}

// Sizes of covers that have already been measured, kept in this browser so a
// second run only re-measures covers that did not pass. Keyed by image URL:
// replacing a cover changes its URL, so a new image is always measured. A
// per-viewer convenience only; when storage is unavailable everything is
// measured, as before.
const CACHE_KEY = "rar.coverQuality.sizes.v1";
const THRESHOLD_KEY = "rar.coverQuality.threshold";
type SizeCache = Record<string, { w: number; h: number }>;

function readCache(): SizeCache {
  try {
    const parsed = JSON.parse(window.localStorage.getItem(CACHE_KEY) ?? "{}") as unknown;
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed as SizeCache : {};
  } catch { return {}; }
}

function writeCache(cache: SizeCache) {
  try { window.localStorage.setItem(CACHE_KEY, JSON.stringify(cache)); } catch { /* storage full or blocked */ }
}

function sourceHost(url: string) {
  try { return new URL(url).hostname.replace(/^www\./, ""); } catch { return "unknown source"; }
}

function editionLabel(cover: QualityCover) {
  const name = cover.series ?? cover.title ?? "Untitled edition";
  return cover.volumeNumber ? `${name}, Vol. ${cover.volumeNumber}` : name;
}

// Runs in the staff member's own browser, which can load every cover host
// (the server and the database cannot). Nothing is saved: it only lists the
// covers that are too small, each linked to the existing replace-cover flow.
export default function CoverQualityCheck({ covers }: { covers: QualityCover[] }) {
  const [results, setResults] = useState<Measured[] | null>(null);
  const [progress, setProgress] = useState(0);
  const [running, setRunning] = useState(false);
  const [threshold, setThresholdState] = useState<number>(350);
  // Read after mount so the server render and first client render agree.
  useEffect(() => {
    try {
      const saved = Number(window.localStorage.getItem(THRESHOLD_KEY));
      if ((THRESHOLDS as readonly number[]).includes(saved)) setThresholdState(saved);
    } catch { /* storage blocked */ }
  }, []);
  function setThreshold(value: number) {
    setThresholdState(value);
    try { window.localStorage.setItem(THRESHOLD_KEY, String(value)); } catch { /* storage blocked */ }
  }
  const [skipped, setSkipped] = useState(0);
  const [toMeasure, setToMeasure] = useState(0);
  const runId = useRef(0);

  async function run(everything: boolean) {
    const id = ++runId.current;
    setRunning(true);
    setProgress(0);
    setResults(null);
    const cache = everything ? {} : readCache();
    const out: Measured[] = new Array(covers.length);
    // An image at a given URL does not change size, so any cover measured
    // before is reused, pass or fail. Replacing a cover changes its URL, so
    // the new image is measured; covers that failed to load are retried.
    const todo: number[] = [];
    let reused = 0;
    covers.forEach((cover, index) => {
      const known = cache[cover.coverImageUrl];
      if (known && known.w > 0) {
        out[index] = { ...cover, width: known.w, height: known.h, failed: false };
        reused += 1;
      } else {
        todo.push(index);
      }
    });
    setSkipped(reused);
    setToMeasure(todo.length);
    let next = 0;
    let done = 0;
    async function worker() {
      while (next < todo.length) {
        const index = todo[next++];
        const size = await measure(covers[index].coverImageUrl);
        out[index] = { ...covers[index], ...size };
        if (!size.failed) cache[covers[index].coverImageUrl] = { w: size.width, h: size.height };
        done += 1;
        if (runId.current === id && (done % 10 === 0 || done === todo.length)) setProgress(done);
      }
    }
    await Promise.all(Array.from({ length: 8 }, worker));
    if (runId.current !== id) return;
    // Forget covers no longer verified, so the stored list cannot grow forever.
    const current = new Set(covers.map((cover) => cover.coverImageUrl));
    writeCache(Object.fromEntries(Object.entries(cache).filter(([url]) => current.has(url))));
    setResults(out);
    setRunning(false);
  }

  const failed = results?.filter((row) => row.failed) ?? [];
  const small = (results?.filter((row) => !row.failed && row.width < threshold) ?? []).sort((a, b) => a.width - b.width);
  const sharp = results ? results.length - failed.length - small.length : 0;

  return (
    <section className="cover-quality">
      <div className="cover-quality-head">
        <div>
          <p className="eyebrow">Image quality</p>
          <h2>Check verified covers for sharpness</h2>
          <p>Measures verified covers in your browser and lists the ones too small to look sharp when shown large, smallest first. Sizes are remembered in this browser, so the next check is instant; only new or replaced covers are measured. Nothing is changed: use “Find a better cover” to replace one.</p>
        </div>
        <div className="cover-quality-actions">
          <label>Flag covers narrower than
            <select value={threshold} onChange={(event) => setThreshold(Number(event.target.value))}>
              {THRESHOLDS.map((value) => <option key={value} value={value}>{value}px</option>)}
            </select>
          </label>
          <button type="button" onClick={() => void run(false)} disabled={running || !covers.length}>
            {running ? `Measuring ${progress} of ${toMeasure}…` : results ? "Check again" : `Check ${covers.length} covers`}
          </button>
          {results && !running ? (
            <button type="button" className="cover-quality-secondary" onClick={() => void run(true)}>Re-measure all {covers.length}</button>
          ) : null}
        </div>
      </div>

      {results ? <>
        <p className="cover-quality-summary" role="status">
          <strong>{small.length}</strong> too small · <strong>{failed.length}</strong> did not load · {sharp} at {threshold}px wide or more
          {skipped ? ` (${skipped} measured before and not re-checked; replaced covers are always measured)` : ""}
        </p>
        {small.length || failed.length ? (
          <ol className="cover-quality-list">
            {[...failed, ...small].map((row) => (
              <li key={row.editionId}>
                {/* eslint-disable-next-line @next/next/no-img-element -- staff checks external source images */}
                {row.failed ? <span className="cover-quality-thumb is-missing">No image</span> : <img className="cover-quality-thumb" src={row.coverImageUrl} alt="" loading="lazy" referrerPolicy="no-referrer" />}
                <div>
                  <strong>{editionLabel(row)}</strong>
                  <span>{[row.publisher, row.language].filter(Boolean).join(" · ")}</span>
                  <span className={row.failed ? "cover-quality-size is-bad" : row.width < 300 ? "cover-quality-size is-bad" : "cover-quality-size"}>
                    {row.failed ? "Image did not load" : `${row.width} × ${row.height} px`} · {sourceHost(row.coverImageUrl)}
                  </span>
                </div>
                <Link href={`/cover-review?edition=${row.editionId}#edition-${row.editionId}`}>Find a better cover</Link>
              </li>
            ))}
          </ol>
        ) : <p className="cover-quality-summary">Every verified cover is at least {threshold}px wide.</p>}
      </> : null}
    </section>
  );
}
