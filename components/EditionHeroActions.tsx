"use client";

import Link from "next/link";
import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import HoldingModal from "@/components/portfolio/HoldingModal";
import type { HoldingEdition } from "@/components/portfolio/HoldingCard";
import { supabase } from "@/lib/supabase";
import { trackPublicJourney } from "@/components/PublicJourneyTracker";
import WantButton from "@/components/WantButton";

export default function EditionHeroActions({ editionId, title }: { editionId: string; title: string }) {
  const [shared, setShared] = useState(false);
  const router = useRouter();
  // "Add to collection" opens the shelf's own add form here, on the edition
  // page, instead of sending the collector to /portfolio. Signed out, it still
  // goes there, because adding needs an account.
  const [open, setOpen] = useState(false);
  const [edition, setEdition] = useState<HoldingEdition | null>(null);
  const [quantity, setQuantity] = useState("1");
  const [purchasePrice, setPurchasePrice] = useState("");
  const [purchaseCurrency, setPurchaseCurrency] = useState("GBP");
  const [purchaseDate, setPurchaseDate] = useState("");
  const [notes, setNotes] = useState("");
  const [isFirstPrint, setIsFirstPrint] = useState(false);
  const [isGoldFoil, setIsGoldFoil] = useState(false);
  const [gradingCompany, setGradingCompany] = useState("");
  const [gradeLabel, setGradeLabel] = useState("");
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [added, setAdded] = useState(false);

  async function openAdd() {
    const { data } = await supabase.auth.getSession();
    if (!data.session) { router.push(`/portfolio?edition=${editionId}`); return; }
    const { data: found } = await supabase.from("manga_editions")
      .select("id,title,series,volume_number,language,isbn_13,edition_statement,printing_number,variant_name,printing_of_edition_id")
      .eq("id", editionId).eq("is_verified", true).maybeSingle();
    if (!found) { router.push(`/portfolio?edition=${editionId}`); return; }
    setEdition(found as HoldingEdition);
    setQuantity("1"); setPurchasePrice(""); setPurchaseCurrency("GBP"); setPurchaseDate(""); setNotes(""); setIsFirstPrint(false); setIsGoldFoil(false); setGradingCompany(""); setGradeLabel(""); setMessage("");
    setOpen(true);
  }

  async function saveHolding(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!edition) return;
    const nextQuantity = Number(quantity);
    const nextPrice = purchasePrice.trim() ? Number(purchasePrice) : null;
    if (!Number.isInteger(nextQuantity) || nextQuantity < 1 || (nextPrice !== null && (!Number.isFinite(nextPrice) || nextPrice < 0))) {
      setMessage("Use a whole quantity and a valid non-negative purchase price."); return;
    }
    setSaving(true); setMessage("");
    const { error } = await supabase.from("portfolio_holdings").insert({
      edition_id: edition.id, quantity: nextQuantity, purchase_price: nextPrice,
      purchase_currency: nextPrice === null ? null : purchaseCurrency.toUpperCase(),
      purchase_date: purchaseDate || null, notes: notes.trim() || null, is_first_print: isFirstPrint, is_gold_foil: isGoldFoil, grading_company: gradingCompany && gradeLabel ? gradingCompany : null, grade_label: gradingCompany && gradeLabel ? gradeLabel : null, updated_at: new Date().toISOString(),
    });
    setSaving(false);
    if (error) {
      setMessage(error.code === "23505" ? "This edition is already on your shelf. Edit it from your shelf instead." : "Your holding could not be saved.");
      return;
    }
    trackPublicJourney("shelf_add");
    setOpen(false); setAdded(true);
    try {
      const { data } = await supabase.auth.getSession();
      const token = data.session?.access_token;
      if (token) void fetch("/api/portfolio-snapshot", { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` }, body: JSON.stringify({ reason: "holding_added" }) });
    } catch { /* The holding is saved; the snapshot catches up later. */ }
  }

  async function shareEdition() {
    const url = window.location.href;
    try {
      if (navigator.share) {
        await navigator.share({ title: `${title} · RAR Index`, url });
      } else {
        await navigator.clipboard.writeText(url);
        setShared(true);
        window.setTimeout(() => setShared(false), 1800);
      }
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
    }
  }

  return (
    <div className="edition-hero-actions">
      {added
        ? <Link className="home-btn" href="/portfolio">On your shelf ✓ <span>→</span></Link>
        : <button className="home-btn" onClick={() => void openAdd()} type="button">Add to collection <span>+</span></button>}
      <WantButton editionId={editionId} owned={added} />
      <Link className="home-btn is-quiet" href={`/portfolio?edition=${editionId}`}>
        <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M3.5 5.5c2.8-1.2 5.7-.7 8.5 1.5v13c-2.8-2.2-5.7-2.7-8.5-1.5v-13Zm17 0c-2.8-1.2-5.7-.7-8.5 1.5v13c2.8-2.2 5.7-2.7 8.5-1.5v-13Z" /></svg>
        Mark as read
      </Link>
      <button className="home-btn is-quiet" onClick={shareEdition} type="button">
        <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M12 3v12m0-12 4 4m-4-4L8 7M6 11H4.5A1.5 1.5 0 0 0 3 12.5v7A1.5 1.5 0 0 0 4.5 21h15a1.5 1.5 0 0 0 1.5-1.5v-7a1.5 1.5 0 0 0-1.5-1.5H18" /></svg>
        {shared ? "Link copied" : "Share"}
      </button>
      <HoldingModal
        editingId={null} message={message} notes={notes}
        onChangeEdition={() => setOpen(false)} onClose={() => setOpen(false)}
        onSelectEdition={setEdition} onSubmit={saveHolding} open={open}
        purchaseCurrency={purchaseCurrency} purchaseDate={purchaseDate} purchasePrice={purchasePrice}
        quantity={quantity} query="" saving={saving} selectedEdition={edition}
        isFirstPrint={isFirstPrint} setIsFirstPrint={setIsFirstPrint} isGoldFoil={isGoldFoil} setIsGoldFoil={setIsGoldFoil} gradingCompany={gradingCompany} setGradingCompany={setGradingCompany} gradeLabel={gradeLabel} setGradeLabel={setGradeLabel} setNotes={setNotes} setPurchaseCurrency={setPurchaseCurrency} setPurchaseDate={setPurchaseDate}
        setPurchasePrice={setPurchasePrice} setQuantity={setQuantity} setQuery={() => undefined} suggestions={[]}
      />
    </div>
  );
}
