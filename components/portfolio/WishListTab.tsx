"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import EditionCover from "@/components/EditionCover";
import { supabase } from "@/lib/supabase";
import { comparisonGroup } from "@/lib/fx";
import { englishTitle } from "@/lib/editionDisplay";

type WantedEdition = {
  id: string; title: string | null; series: string | null; volume_number: string | null; language: string | null;
  publisher: string | null; cover_image_url: string | null; cover_verification_status: string | null;
};
type Want = { id: string; edition_id: string; created_at: string; edition: WantedEdition | null };
type Sale = { edition_id: string; sold_date: string | null; sale_price: number | null; currency: string | null; grading_company: string | null; grade_label: string | null; listing_title: string | null };

function money(value: number, currency: string) {
  try { return new Intl.NumberFormat("en-GB", { style: "currency", currency, maximumFractionDigits: value >= 100 ? 0 : 2 }).format(value); }
  catch { return `${value} ${currency}`; }
}

/**
 * The collector's private wish list: exact editions they want. Each shows the
 * most recent verified raw (ungraded) sale, in the currency it sold in, as a
 * guide to what a copy costs. Graded sales are a different market and aren't
 * mixed in. "Got it" moves the edition to the shelf (the database then drops
 * it from the wish list).
 */
export default function WishListTab({ onShelfChanged }: { onShelfChanged: () => void }) {
  const [wants, setWants] = useState<Want[] | null>(null);
  const [sales, setSales] = useState<Map<string, { last: Sale; count: number }>>(new Map());
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    const { data, error: loadError } = await supabase.from("wishlist_items")
      .select("id,edition_id,created_at,edition:manga_editions(id,title,series,volume_number,language,publisher,cover_image_url,cover_verification_status)")
      .order("created_at", { ascending: false });
    if (loadError) { setError("Your wish list could not be loaded."); setWants([]); return; }
    const rows = (data ?? []) as unknown as Want[];
    setWants(rows);
    const ids = rows.map((row) => row.edition_id);
    if (!ids.length) { setSales(new Map()); return; }
    const found: Sale[] = [];
    for (let index = 0; index < ids.length; index += 100) {
      const { data: saleRows } = await supabase.from("price_observations")
        .select("edition_id,sold_date,sale_price,currency,grading_company,grade_label,listing_title")
        .in("edition_id", ids.slice(index, index + 100))
        .eq("sale_status", "confirmed").eq("match_status", "verified_match")
        .not("source_listing_url", "is", null)
        .order("sold_date", { ascending: false }).limit(1000);
      found.push(...((saleRows ?? []) as Sale[]));
    }
    const next = new Map<string, { last: Sale; count: number }>();
    for (const sale of found) {
      if (sale.sale_price === null || !sale.currency) continue;
      if (comparisonGroup({ ...sale, sale_price: sale.sale_price, currency: sale.currency }).key !== "Raw") continue;
      const current = next.get(sale.edition_id);
      if (current) current.count += 1;
      else next.set(sale.edition_id, { last: sale, count: 1 });
    }
    setSales(next);
  }, []);

  useEffect(() => { void load(); }, [load]);

  async function remove(want: Want) {
    setBusy(want.id); setError("");
    const { error: removeError } = await supabase.from("wishlist_items").delete().eq("id", want.id);
    setBusy(null);
    if (removeError) { setError("That could not be removed. Try again."); return; }
    setWants((current) => (current ?? []).filter((row) => row.id !== want.id));
  }

  async function gotIt(want: Want) {
    setBusy(want.id); setError("");
    const { error: addError } = await supabase.from("portfolio_holdings").insert({ edition_id: want.edition_id, quantity: 1, updated_at: new Date().toISOString() });
    if (addError && addError.code !== "23505") { setBusy(null); setError("That could not be moved to your shelf. Try again."); return; }
    // The database clears the want when the book reaches the shelf; this
    // covers a book that was already there.
    await supabase.from("wishlist_items").delete().eq("id", want.id);
    setBusy(null);
    setWants((current) => (current ?? []).filter((row) => row.id !== want.id));
    onShelfChanged();
  }

  return (
    <div className="portfolio-panel wish-list" id="portfolio-panel-wishlist" role="tabpanel" aria-labelledby="portfolio-tab-wishlist">
      <div className="wish-list-head">
        <div>
          <h2>Wish list</h2>
          <p>Exact editions you want. Private to you. Add more with <b>Want this</b> on any edition page{" "}or from your <Link href="/portfolio/anilist">AniList list</Link>.</p>
        </div>
        <Link className="portfolio-add-cta portfolio-add-cta-secondary" href="/browse">Browse editions</Link>
      </div>
      {error ? <p className="status-message" role="alert">{error}</p> : null}
      {wants === null ? <p className="status-message">Loading your wish list…</p>
        : !wants.length ? <p className="status-message">Nothing on your wish list yet. Open any edition and press <b>Want this</b>.</p>
          : <div className="wish-list-grid">
            {wants.map((want) => {
              const edition = want.edition;
              const sale = sales.get(want.edition_id);
              const name = edition ? `${englishTitle(edition) || edition.series || "Edition"}` : "Edition";
              return <article className="wish-card" key={want.id}>
                <Link className="wish-card-cover" href={`/edition/${want.edition_id}`}>
                  <EditionCover title={name} series={edition?.series ?? null} volumeNumber={edition?.volume_number ?? null} language={edition?.language ?? null} imageUrl={edition?.cover_image_url ?? null} imageStatus={edition?.cover_verification_status ?? null} />
                </Link>
                <div className="wish-card-body">
                  <Link className="wish-card-title" href={`/edition/${want.edition_id}`}>{edition?.series ?? name}{edition?.volume_number ? ` Vol. ${edition.volume_number}` : ""}</Link>
                  <span className="wish-card-meta">{[edition?.language, edition?.publisher].filter(Boolean).join(" · ")}</span>
                  <span className="wish-card-price">
                    {sale ? <>Last sold {money(Number(sale.last.sale_price), sale.last.currency as string)}{sale.last.sold_date ? ` · ${new Date(`${sale.last.sold_date}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}` : ""}<small>{sale.count} verified raw sale{sale.count === 1 ? "" : "s"}</small></> : <small>No verified raw sale yet</small>}
                  </span>
                  <div className="wish-card-actions">
                    <button disabled={busy === want.id} onClick={() => void gotIt(want)} type="button">Got it → shelf</button>
                    <button className="is-quiet" disabled={busy === want.id} onClick={() => void remove(want)} type="button">Remove</button>
                  </div>
                </div>
              </article>;
            })}
          </div>}
    </div>
  );
}
