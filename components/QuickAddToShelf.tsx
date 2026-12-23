"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { trackPublicJourney } from "@/components/PublicJourneyTracker";

// One lookup per page for every quick-add button: is anyone signed in, and
// which editions are already on their shelf.
let shelfLookup: Promise<{ signedIn: boolean; owned: Set<string> }> | null = null;
function loadShelf() {
  shelfLookup ??= (async () => {
    const { data } = await supabase.auth.getSession();
    if (!data.session) return { signedIn: false, owned: new Set<string>() };
    const { data: rows } = await supabase.from("portfolio_holdings").select("edition_id");
    return { signedIn: true, owned: new Set((rows ?? []).map((row) => row.edition_id as string)) };
  })();
  return shelfLookup;
}

async function refreshSnapshot() {
  try {
    const { data } = await supabase.auth.getSession();
    const token = data.session?.access_token;
    if (!token) return;
    await fetch("/api/portfolio-snapshot", { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` }, body: JSON.stringify({ reason: "holding_added" }) });
  } catch { /* The holding is saved; the snapshot catches up later. */ }
}

/**
 * The small "+" on a browse card: adds one copy of this exact edition to the
 * signed-in collector's shelf in one tap (price, date and notes can be added
 * later on the shelf). Signed out, it opens the normal add flow, which asks
 * them to sign in first.
 */
export default function QuickAddToShelf({ editionId, title, goldFoil = false }: { editionId: string; title: string; goldFoil?: boolean }) {
  const [state, setState] = useState<"unknown" | "signed-out" | "idle" | "saving" | "owned" | "added" | "error">("unknown");

  useEffect(() => {
    let live = true;
    void loadShelf().then(({ signedIn, owned }) => {
      if (!live) return;
      setState(!signedIn ? "signed-out" : owned.has(editionId) ? "owned" : "idle");
    });
    return () => { live = false; };
  }, [editionId]);

  async function add() {
    if (state !== "idle" && state !== "error") return;
    setState("saving");
    const { error } = await supabase.from("portfolio_holdings").insert({ edition_id: editionId, quantity: 1, ...(goldFoil ? { is_gold_foil: true } : {}), updated_at: new Date().toISOString() });
    if (error && error.code !== "23505") { setState("error"); return; }
    (await loadShelf()).owned.add(editionId);
    setState(error ? "owned" : "added");
    if (!error) { trackPublicJourney("shelf_add"); void refreshSnapshot(); }
  }

  if (state === "unknown") return null;
  if (state === "signed-out") {
    return (
      <Link aria-label={`Add ${title} to your shelf`} className="quick-add" href={`/portfolio?edition=${editionId}`} title="Add to your shelf">
        <BookPlus />
      </Link>
    );
  }
  if (state === "owned" || state === "added") {
    return (
      <Link aria-label={`${title} is on your shelf`} className="quick-add is-owned" href="/portfolio" title={state === "added" ? "Added to your shelf" : "On your shelf"}>
        <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M5 12.5 10 17.5 19 7" /></svg>
        {state === "added" ? <span>Added</span> : null}
      </Link>
    );
  }
  return (
    <button aria-label={`Add ${goldFoil ? "gold-foil " : ""}${title} to your shelf`} className={`quick-add${state === "error" ? " is-error" : ""}`} disabled={state === "saving"} onClick={() => void add()} title={state === "error" ? "Could not add. Try again" : goldFoil ? "Add the gold-foil copy to your shelf" : "Add to your shelf"} type="button">
      <BookPlus />
    </button>
  );
}

function BookPlus() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24">
      <path d="M4 5.5c2.4-1 4.8-.6 7 1v12.5c-2.2-1.6-4.6-2-7-1V5.5Z" />
      <path d="M11 6.5c1-.7 2-1.1 3-1.2" />
      <path d="M18 9v8M14 13h8" />
    </svg>
  );
}
