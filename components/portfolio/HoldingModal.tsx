"use client";

import { FormEvent, useEffect, useRef } from "react";
import type { HoldingEdition } from "@/components/portfolio/HoldingCard";
import Link from "next/link";
import { canBeGoldFoil } from "@/lib/goldFoil";
import { GRADE_OPTIONS, GRADING_COMPANIES } from "@/lib/copyGrading";

function editionLabel(edition: HoldingEdition) {
  return [
    edition.title,
    edition.volume_number ? `Vol. ${edition.volume_number}` : null,
    edition.language,
    edition.printing_number ? `Printing ${edition.printing_number}` : edition.edition_statement,
    edition.variant_name,
    edition.isbn_13 ? `ISBN ${edition.isbn_13}` : null,
  ].filter(Boolean).join(" | ");
}

type HoldingModalProps = {
  open: boolean;
  editingId: string | null;
  query: string;
  setQuery: (value: string) => void;
  suggestions: HoldingEdition[];
  selectedEdition: HoldingEdition | null;
  onSelectEdition: (edition: HoldingEdition) => void;
  onChangeEdition: () => void;
  quantity: string;
  setQuantity: (value: string) => void;
  purchasePrice: string;
  setPurchasePrice: (value: string) => void;
  purchaseCurrency: string;
  setPurchaseCurrency: (value: string) => void;
  purchaseDate: string;
  setPurchaseDate: (value: string) => void;
  notes: string;
  setNotes: (value: string) => void;
  isFirstPrint: boolean;
  setIsFirstPrint: (value: boolean) => void;
  isGoldFoil: boolean;
  setIsGoldFoil: (value: boolean) => void;
  gradingCompany: string;
  setGradingCompany: (value: string) => void;
  gradeLabel: string;
  setGradeLabel: (value: string) => void;
  saving: boolean;
  message: string;
  noMatchFor?: string | null;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  onClose: () => void;
};

export default function HoldingModal({
  open, editingId, query, setQuery, suggestions, selectedEdition, onSelectEdition, onChangeEdition,
  quantity, setQuantity, purchasePrice, setPurchasePrice, purchaseCurrency, setPurchaseCurrency,
  purchaseDate, setPurchaseDate, notes, setNotes, isFirstPrint, setIsFirstPrint, isGoldFoil, setIsGoldFoil, gradingCompany, setGradingCompany, gradeLabel, setGradeLabel, saving, message, noMatchFor = null, onSubmit, onClose,
}: HoldingModalProps) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const firstFieldRef = useRef<HTMLInputElement>(null);

  // onClose is a new function on every parent render. Depending on it re-ran
  // this effect on every keystroke anywhere in the form, and each run moved
  // focus back to the search box: typing a quantity or price before choosing
  // an edition jumped the cursor away, and on phones re-opened the keyboard
  // and scrolled the form. Focus once when the form opens; read the latest
  // onClose through a ref for Escape.
  const onCloseRef = useRef(onClose);
  useEffect(() => { onCloseRef.current = onClose; }, [onClose]);
  useEffect(() => {
    if (!open) return;
    firstFieldRef.current?.focus();
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") onCloseRef.current();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open]);

  if (!open) return null;

  const visibleSuggestions = !selectedEdition && query.trim().length >= 2 ? suggestions : [];

  // A purchase price in a currency other than the display currency can only
  // be converted with a real date to look up a real historical rate for
  // (convertAmount in lib/portfolioValuation.ts returns null without one),
  // so a priced holding with no date silently drops out of the cost total.
  // Prefill today the moment a price is typed -- visibly, in the field the
  // user can still correct, rather than assuming a date at save time.
  function handlePriceChange(value: string) {
    setPurchasePrice(value);
    if (value.trim() && !purchaseDate) setPurchaseDate(new Date().toISOString().slice(0, 10));
  }

  return (
    <div className="holding-modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <div aria-labelledby="holding-modal-title" aria-modal="true" className="holding-modal" ref={dialogRef} role="dialog">
        <div className="holding-modal-head">
          <p className="eyebrow">{editingId ? "Edit holding" : "Add to portfolio"}</p>
          <h2 id="holding-modal-title">{editingId ? "Update holding" : "Track an edition"}</h2>
          <button aria-label="Close" className="holding-modal-close" onClick={onClose} type="button">×</button>
        </div>
        <p className="holding-modal-intro">Only verified RAR publications can be added. Raw condition remains on the original sale source; it is not a portfolio valuation field.</p>
        <form onSubmit={onSubmit}>
          <label>RAR edition
            {selectedEdition ? (
              <div className="portfolio-selected-edition">
                <strong>{editionLabel(selectedEdition)}</strong>
                <button onClick={onChangeEdition} type="button">Change</button>
              </div>
            ) : (
              <>
                <input autoComplete="off" onChange={(event) => setQuery(event.target.value)} placeholder="e.g. Naruto 5, One Piece vol 1, or an ISBN" ref={firstFieldRef} value={query} />
                {visibleSuggestions.length ? (
                  <div className="portfolio-suggestions">
                    {visibleSuggestions.map((edition) => <button key={edition.id} onClick={() => onSelectEdition(edition)} type="button">{editionLabel(edition)}</button>)}
                  </div>
                ) : null}
                {!visibleSuggestions.length && noMatchFor ? (
                  <p className="portfolio-no-match" role="status">
                    No verified RAR edition matches “{noMatchFor}”. Try just the series name, or check the volume number. RAR only lists editions it has checked, so yours may not be catalogued yet: <Link href="/request-edition">request it</Link>.
                  </p>
                ) : null}
              </>
            )}
          </label>
          <label>Quantity<input min="1" onChange={(event) => setQuantity(event.target.value)} required step="1" type="number" value={quantity} /></label>
          <label className="holding-first-print"><input checked={isFirstPrint} onChange={(event) => setIsFirstPrint(event.target.checked)} type="checkbox" /> <span>My copy is a first print <small>Decides which sales value it</small></span></label>
          {selectedEdition && (isGoldFoil || canBeGoldFoil(selectedEdition)) ? <label className="holding-first-print"><input checked={isGoldFoil} onChange={(event) => setIsGoldFoil(event.target.checked)} type="checkbox" /> My copy has the gold-foil cover</label> : null}
          <div className="holding-grading">
            <label>
              <span>Graded copy <small>A slab is valued only from sales with the same company and grade</small></span>
              <select onChange={(event) => { setGradingCompany(event.target.value); if (!event.target.value) setGradeLabel(""); }} value={gradingCompany}>
                <option value="">Not graded</option>
                {GRADING_COMPANIES.map((company) => <option key={company} value={company}>{company}</option>)}
              </select>
            </label>
            {gradingCompany ? <label>
              <span>Grade</span>
              <select onChange={(event) => setGradeLabel(event.target.value)} required value={gradeLabel}>
                <option disabled value="">Choose grade</option>
                {GRADE_OPTIONS.map((grade) => <option key={grade} value={grade}>{grade}</option>)}
              </select>
            </label> : null}
          </div>
          {/* What you paid is the one figure RAR can chart the moment you
              enter it. Verified market evidence exists for only a small part
              of the catalogue, so without a purchase price a holding has
              nothing to plot until RAR proves a comparable sale -- hence the
              prominence and the explanation, rather than a bare "Optional".
              It stays genuinely optional: gifts and inherited copies have no
              purchase price, and inventing one would be a fabricated figure. */}
          <label className="holding-price-field">Purchase price per copy
            <small>Powers your portfolio chart from day one</small>
            <input min="0" onChange={(event) => handlePriceChange(event.target.value)} placeholder="e.g. 24.99" step="0.01" type="number" value={purchasePrice} />
          </label>
          <label>Purchase currency<input disabled={!purchasePrice.trim()} maxLength={3} onChange={(event) => setPurchaseCurrency(event.target.value.toUpperCase())} value={purchaseCurrency} /></label>
          <label>Purchase date <small>{purchasePrice.trim() ? "Used to convert what you paid" : "Optional"}</small><input onChange={(event) => setPurchaseDate(event.target.value)} type="date" value={purchaseDate} /></label>
          {!purchasePrice.trim() ? (
            <p className="holding-price-hint">
              No purchase price? The holding still tracks, and RAR will value it as soon as it verifies a comparable sale — your chart just won&apos;t show a cost line for it.
            </p>
          ) : null}
          <label>Notes <small>Optional</small><textarea onChange={(event) => setNotes(event.target.value)} placeholder="Where you found it, personal note, etc." value={notes} /></label>
          <div className="portfolio-form-actions">
            <button disabled={saving} type="submit">{saving ? "Saving..." : editingId ? "Save holding" : "Add holding"}</button>
            <button className="portfolio-text-button" onClick={onClose} type="button">Cancel</button>
          </div>
          {message ? <p role="status">{message}</p> : null}
        </form>
      </div>
    </div>
  );
}
