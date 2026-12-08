"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { EditionOption } from "@/lib/editionMove";

// "Wrong edition? Move it." Lists every RAR edition of the same series (all
// languages, volumes and variants) and moves an unreviewed sale finding to the
// chosen one. Moving is not approving: the sale still waits for its own
// decision against the new edition, and the move is audited with initials.

export default function MoveEditionControl({
  kind, id, series, currentLabel, reviewer, onMoved, autoOpen = false,
}: {
  kind: "outcome" | "observation";
  id: string;
  series: string;
  currentLabel: string;
  reviewer: string;
  onMoved: (editionLabel: string) => void;
  autoOpen?: boolean;
}) {
  const [open, setOpen] = useState(autoOpen);
  const [options, setOptions] = useState<EditionOption[] | null>(null);
  const [filter, setFilter] = useState("");
  const [choice, setChoice] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const filterInput = useRef<HTMLInputElement>(null);

  useEffect(() => { if (autoOpen) setOpen(true); }, [autoOpen]);
  useEffect(() => {
    if (!open || options) return;
    let cancelled = false;
    void (async () => {
      try {
        const response = await fetch("/api/listing-outcomes", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "edition-options", series }),
        });
        const data = await response.json().catch(() => ({})) as { options?: EditionOption[]; error?: string };
        if (cancelled) return;
        if (!response.ok || !data.options) { setError(data.error ?? "The editions could not be loaded."); return; }
        setOptions(data.options);
      } catch {
        if (!cancelled) setError("The editions could not be loaded.");
      }
    })();
    filterInput.current?.focus();
    return () => { cancelled = true; };
  }, [open, options, series]);

  const shown = useMemo(() => {
    const words = filter.toLocaleLowerCase().split(/\s+/).filter(Boolean);
    return (options ?? []).filter((option) => words.every((word) => `${option.label} ${option.detail}`.toLocaleLowerCase().includes(word)));
  }, [options, filter]);

  async function move() {
    if (!choice) return;
    if (!reviewer.trim()) { setError("Add your initials first."); return; }
    setBusy(true);
    setError("");
    try {
      const response = await fetch(kind === "outcome" ? "/api/listing-outcomes" : "/api/review", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(kind === "outcome"
          ? { action: "move-edition", outcomeId: id, editionId: choice, reviewer: reviewer.trim() }
          : { action: "move-edition", observationId: id, editionId: choice, reviewer: reviewer.trim() }),
      });
      const data = await response.json().catch(() => ({})) as { editionLabel?: string; error?: string };
      if (!response.ok || !data.editionLabel) { setError(data.error ?? "It could not be moved."); return; }
      setOpen(false);
      setChoice("");
      onMoved(data.editionLabel);
    } catch {
      setError("It could not be moved. Refresh and try again.");
    } finally {
      setBusy(false);
    }
  }

  if (!open) {
    return <button className="move-edition-open" onClick={() => setOpen(true)} type="button">Wrong edition? Move it</button>;
  }
  return (
    <div className="move-edition" role="group" aria-label="Move to another edition">
      <p>Now on <b>{currentLabel}</b>. Which edition is this copy?</p>
      <input aria-label="Filter editions" onChange={(event) => setFilter(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Escape") { event.stopPropagation(); setOpen(false); }
          if (event.key === "Enter" && shown.length === 1) { event.preventDefault(); setChoice(shown[0].id); }
        }}
        placeholder="Type to filter, e.g. english 1" ref={filterInput} value={filter} />
      {options === null && !error ? <p className="move-edition-note">Loading editions…</p> : null}
      {options ? (
        <select aria-label="Edition" onChange={(event) => setChoice(event.target.value)} size={Math.min(8, Math.max(3, shown.length))} value={choice}>
          {shown.map((option) => <option key={option.id} value={option.id}>{option.label}{option.detail ? ` — ${option.detail}` : ""}</option>)}
        </select>
      ) : null}
      {options && !shown.length ? <p className="move-edition-note">No edition matches. If the right edition isn't in RAR yet, deny this one for now.</p> : null}
      <div className="move-edition-actions">
        <button disabled={busy || !choice} onClick={() => void move()} type="button">{busy ? "Moving…" : "Move here"}</button>
        <button disabled={busy} onClick={() => setOpen(false)} type="button">Cancel</button>
      </div>
      {error ? <p className="coverage-review-error" role="alert">{error}</p> : null}
      <p className="move-edition-note">Moving does not approve the sale. It still needs your decision against the new edition.</p>
    </div>
  );
}
