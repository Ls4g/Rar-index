"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";

/**
 * "Want this" on an edition page: puts this exact edition on the signed-in
 * collector's private wish list, or takes it off. Signed out, it sends them
 * to sign in. Owned editions don't show it (adding to the shelf clears the
 * want automatically).
 */
export default function WantButton({ editionId, owned = false }: { editionId: string; owned?: boolean }) {
  const router = useRouter();
  const [state, setState] = useState<"unknown" | "signed-out" | "off" | "on" | "owned" | "saving">("unknown");

  useEffect(() => {
    let live = true;
    void (async () => {
      const { data } = await supabase.auth.getSession();
      if (!live) return;
      if (!data.session) { setState("signed-out"); return; }
      const [{ data: want }, { data: holding }] = await Promise.all([
        supabase.from("wishlist_items").select("id").eq("edition_id", editionId).maybeSingle(),
        supabase.from("portfolio_holdings").select("id").eq("edition_id", editionId).maybeSingle(),
      ]);
      if (!live) return;
      setState(holding ? "owned" : want ? "on" : "off");
    })();
    return () => { live = false; };
  }, [editionId]);

  useEffect(() => { if (owned) setState("owned"); }, [owned]);

  async function toggle() {
    if (state === "signed-out") { router.push(`/portfolio?edition=${editionId}`); return; }
    if (state !== "on" && state !== "off") return;
    const wasOn = state === "on";
    setState("saving");
    const { error } = wasOn
      ? await supabase.from("wishlist_items").delete().eq("edition_id", editionId)
      : await supabase.from("wishlist_items").insert({ edition_id: editionId });
    setState(error && error.code !== "23505" ? (wasOn ? "on" : "off") : wasOn ? "off" : "on");
  }

  if (state === "unknown" || state === "owned") return null;
  const on = state === "on";
  return (
    <button aria-pressed={on} className={`home-btn is-quiet want-button${on ? " is-on" : ""}`} disabled={state === "saving"} onClick={() => void toggle()} type="button">
      <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.2a4.3 4.3 0 0 1 7.5 2.6C19.5 15.4 12 20 12 20Z" /></svg>
      {on ? "On your wish list" : "Want this"}
    </button>
  );
}
