"use client";

import Link from "next/link";
import { FormEvent, useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabase";
import { trackPublicJourney } from "@/components/PublicJourneyTracker";

type Edition = {
  id: string; title: string | null; series: string | null; volume_number: string | null; language: string | null;
  publisher: string | null; isbn_13: string | null; release_date: string | null; format: string | null;
  cover_image_url: string | null; cover_verification_status: string | null;
};
type MatchedEntry = { anilistId: number; title: string; status: string | null; progressVolumes: number | null; siteUrl: string | null; rarSeries: string[]; editions: Edition[] };
type UnmatchedEntry = { anilistId: number; title: string; status: string | null; siteUrl: string | null };
type ImportResult = { username: string; totalEntries: number; matched: MatchedEntry[]; unmatched: UnmatchedEntry[] };

const STATUS_LABEL: Record<string, string> = {
  CURRENT: "Reading", REPEATING: "Rereading", COMPLETED: "Completed", PAUSED: "Paused", DROPPED: "Dropped", PLANNING: "Planning to read",
};

function volumeNumber(edition: Edition) {
  const value = Number.parseFloat(edition.volume_number ?? "");
  return Number.isFinite(value) ? value : 9999;
}

// One row per physical edition line: same series, language and publisher.
function editionGroups(editions: Edition[]) {
  const groups = new Map<string, { label: string; series: string; editions: Edition[] }>();
  for (const edition of editions) {
    const key = `${edition.series}|${edition.language}|${edition.publisher}`;
    const group = groups.get(key) ?? { label: [edition.language, edition.publisher].filter(Boolean).join(" · "), series: edition.series ?? "", editions: [] };
    group.editions.push(edition);
    groups.set(key, group);
  }
  return [...groups.values()]
    .map((group) => ({ ...group, editions: group.editions.sort((a, b) => volumeNumber(a) - volumeNumber(b) || (a.release_date ?? "").localeCompare(b.release_date ?? "")) }))
    .sort((a, b) => a.series.localeCompare(b.series) || Number(a.label.startsWith("Japanese")) - Number(b.label.startsWith("Japanese")) || a.label.localeCompare(b.label));
}

function chipLabel(edition: Edition, group: Edition[]) {
  const base = edition.volume_number ? `Vol. ${edition.volume_number}` : (edition.title ?? "Edition");
  const twins = group.filter((other) => other.volume_number === edition.volume_number);
  if (twins.length < 2) return base;
  return `${base} · ${edition.format || `…${edition.isbn_13?.slice(-4) ?? ""}`}`;
}

export default function AniListImport() {
  const [session, setSession] = useState<"loading" | "signed-out" | "signed-in">("loading");
  const [owned, setOwned] = useState<Set<string>>(new Set());
  const [username, setUsername] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<ImportResult | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [saving, setSaving] = useState(false);
  const [added, setAdded] = useState<{ count: number; target: "shelf" | "wishlist" } | null>(null);

  useEffect(() => {
    void (async () => {
      const { data } = await supabase.auth.getSession();
      if (!data.session) { setSession("signed-out"); return; }
      const { data: rows } = await supabase.from("portfolio_holdings").select("edition_id");
      setOwned(new Set((rows ?? []).map((row) => row.edition_id as string)));
      setSession("signed-in");
    })();
  }, []);

  async function find(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true); setError(""); setResult(null); setSelected(new Set()); setAdded(null);
    try {
      const { data } = await supabase.auth.getSession();
      const token = data.session?.access_token;
      if (!token) { setSession("signed-out"); return; }
      const response = await fetch("/api/anilist-import", {
        method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ username }),
      });
      const body = await response.json().catch(() => ({})) as ImportResult & { error?: string };
      if (!response.ok) { setError(body.error ?? "The list could not be read."); return; }
      setResult(body);
    } catch {
      setError("The list could not be read. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  function toggle(ids: string[], on: boolean) {
    setSelected((current) => {
      const next = new Set(current);
      for (const id of ids) {
        if (owned.has(id)) continue;
        if (on) next.add(id); else next.delete(id);
      }
      return next;
    });
  }

  async function addSelected(target: "shelf" | "wishlist") {
    const ids = [...selected].filter((id) => !owned.has(id));
    if (!ids.length) return;
    setSaving(true); setError("");
    const now = new Date().toISOString();
    const table = target === "shelf" ? "portfolio_holdings" : "wishlist_items";
    const row = (id: string): Record<string, string | number> => target === "shelf" ? { edition_id: id, quantity: 1, updated_at: now } : { edition_id: id, source: "anilist_import" };
    let saved = 0;
    for (let index = 0; index < ids.length; index += 100) {
      const chunk = ids.slice(index, index + 100);
      const { error: chunkError } = await supabase.from(table).insert(chunk.map(row));
      if (!chunkError) { saved += chunk.length; continue; }
      // One book already there fails the whole batch, so fall back to one at a time.
      for (const id of chunk) {
        const { error: rowError } = await supabase.from(table).insert(row(id));
        if (!rowError) saved += 1;
        else if (rowError.code !== "23505") { setError("Some books could not be added. Try again."); }
      }
    }
    if (target === "shelf") setOwned((current) => new Set([...current, ...ids]));
    setSelected(new Set());
    setAdded({ count: saved, target });
    setSaving(false);
    if (saved && target === "shelf") {
      trackPublicJourney("shelf_add");
      try {
        const { data } = await supabase.auth.getSession();
        const token = data.session?.access_token;
        if (token) await fetch("/api/portfolio-snapshot", { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` }, body: JSON.stringify({ reason: "holding_added" }) });
      } catch { /* The books are saved; the shelf value catches up later. */ }
    }
  }

  const onRar = result?.matched.length ?? 0;
  const selectable = useMemo(() => new Set(result?.matched.flatMap((entry) => entry.editions.map((edition) => edition.id)) ?? []), [result]);
  const selectedCount = [...selected].filter((id) => selectable.has(id)).length;

  if (session === "loading") return <section className="anilist-import"><p className="anilist-muted">Loading…</p></section>;
  if (session === "signed-out") {
    return <section className="anilist-import">
      <p className="eyebrow">Import from AniList</p>
      <h1>Sign in first</h1>
      <p className="anilist-lede">Your AniList list becomes a checklist for your RAR shelf, so you need to be signed in.</p>
      <Link className="anilist-button" href="/portfolio">Sign in or create a shelf</Link>
    </section>;
  }

  return <section className="anilist-import">
    <Link className="anilist-back" href="/portfolio">← Back to your shelf</Link>
    <p className="eyebrow">Import from AniList</p>
    <h1>Bring your AniList list</h1>
    <p className="anilist-lede">
      AniList knows what you read, not which copies you own, so nothing is added until you tick it.
      We match your list to the series on RAR, then you pick the exact editions you own, or want.
    </p>
    <form className="anilist-form" onSubmit={find}>
      <label>
        <span>AniList username</span>
        <input autoComplete="off" onChange={(event) => setUsername(event.target.value)} placeholder="e.g. YourName" required value={username} />
      </label>
      <button className="anilist-button" disabled={busy} type="submit">{busy ? "Reading your list…" : "Find my manga"}</button>
    </form>
    <p className="anilist-muted">Your manga list must be public on AniList. RAR doesn&apos;t keep your AniList username.</p>
    {error ? <p className="anilist-error" role="alert">{error}</p> : null}
    {added ? <p className="anilist-success" role="status">Added {added.count} book{added.count === 1 ? "" : "s"} to your {added.target === "shelf" ? "shelf" : "wish list"}. <Link href="/portfolio">{added.target === "shelf" ? "View your shelf" : "Open your shelf, then the Wish list tab"} →</Link></p> : null}

    {result ? <>
      <h2 className="anilist-summary">{result.totalEntries} manga on {result.username}&apos;s list · {onRar} on RAR</h2>
      {!onRar ? <p className="anilist-muted">None of your series are on RAR yet. We&apos;ve noted them, so we know what collectors want next.</p> : null}
      <div className="anilist-series-list">
        {result.matched.map((entry) => {
          const groups = editionGroups(entry.editions);
          return <article className="anilist-series" key={entry.anilistId}>
            <header>
              <h3>{entry.title}</h3>
              <span className="anilist-status">{STATUS_LABEL[entry.status ?? ""] ?? "On your list"}</span>
              {entry.siteUrl ? <a className="anilist-link" href={entry.siteUrl} rel="noreferrer" target="_blank">AniList ↗</a> : null}
            </header>
            {entry.progressVolumes ? <p className="anilist-muted">AniList says you&apos;ve read {entry.progressVolumes} volume{entry.progressVolumes === 1 ? "" : "s"}. Only tick the ones you own.</p> : null}
            {groups.map((group) => {
              const ids = group.editions.map((edition) => edition.id);
              const free = ids.filter((id) => !owned.has(id));
              const allOn = free.length > 0 && free.every((id) => selected.has(id));
              return <div className="anilist-group" key={`${group.series}|${group.label}`}>
                <div className="anilist-group-head">
                  <strong>{group.series !== entry.title ? `${group.series} · ` : ""}{group.label}</strong>
                  {free.length ? <button className="anilist-text-button" onClick={() => toggle(free, !allOn)} type="button">{allOn ? "Clear" : "Select all"}</button> : <span className="anilist-muted">All on your shelf</span>}
                </div>
                <div className="anilist-chips">
                  {group.editions.map((edition) => {
                    const isOwned = owned.has(edition.id);
                    const isOn = selected.has(edition.id);
                    return <button
                      aria-pressed={isOwned || isOn}
                      className={`anilist-chip${isOwned ? " is-owned" : isOn ? " is-on" : ""}`}
                      disabled={isOwned}
                      key={edition.id}
                      onClick={() => toggle([edition.id], !isOn)}
                      title={`${edition.title ?? ""}${edition.isbn_13 ? ` · ISBN ${edition.isbn_13}` : ""}${isOwned ? " · on your shelf" : ""}`}
                      type="button"
                    >{isOwned ? "✓ " : ""}{chipLabel(edition, group.editions)}</button>;
                  })}
                </div>
              </div>;
            })}
          </article>;
        })}
      </div>

      {result.unmatched.length ? <details className="anilist-unmatched">
        <summary>Not on RAR yet ({result.unmatched.length})</summary>
        <p className="anilist-muted">We&apos;ve noted these, so we know which series collectors want added next.</p>
        <ul>{result.unmatched.map((entry) => <li key={entry.anilistId}>{entry.siteUrl ? <a href={entry.siteUrl} rel="noreferrer" target="_blank">{entry.title}</a> : entry.title}</li>)}</ul>
      </details> : null}

      {onRar ? <div className="anilist-action-bar">
        <span>{selectedCount ? `${selectedCount} book${selectedCount === 1 ? "" : "s"} selected` : "Tick books you own, or want"}</span>
        <div className="anilist-action-buttons">
          <button className="anilist-button is-quiet" disabled={!selectedCount || saving} onClick={() => void addSelected("wishlist")} type="button">Add to wish list</button>
          <button className="anilist-button" disabled={!selectedCount || saving} onClick={() => void addSelected("shelf")} type="button">{saving ? "Adding…" : "I own these"}</button>
        </div>
      </div> : null}
    </> : null}
  </section>;
}
