"use client";

import Link from "next/link";
import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import { supabase } from "@/lib/supabase";
import { createSubmitGuard, signUpOutcome } from "@/lib/authSubmission";
import { type FxRate } from "@/lib/fx";
import {
  computeEditionMetrics,
  familyIdsFor,
  resolvePublicationFamily,
  type ValuationSale,
} from "@/lib/portfolioValuation";
import { useMarketCurrency } from "@/lib/useMarketCurrency";
import PublicHeader from "@/components/PublicHeader";
import PortfolioAuth, { type AuthCover, type AuthMode } from "@/components/portfolio/PortfolioAuth";
import PortfolioTabs, { type PortfolioTabKey } from "@/components/portfolio/PortfolioTabs";
import WishListTab from "@/components/portfolio/WishListTab";
import { readCopyGrading } from "@/lib/copyGrading";
import OverviewTab from "@/components/portfolio/OverviewTab";
import HoldingsTab from "@/components/portfolio/HoldingsTab";
import PerformanceTab from "@/components/portfolio/PerformanceTab";
import { type SummaryMetric } from "@/components/portfolio/PortfolioSummary";
import { type Holding, type HoldingEdition } from "@/components/portfolio/HoldingCard";
import HoldingModal from "@/components/portfolio/HoldingModal";
import { type LiveListingActivity, type RecentHoldingActivity, type RecentSaleActivity } from "@/components/portfolio/ActivityFeed";
import { type PortfolioSnapshotPoint } from "@/components/portfolio/PortfolioValueChart";
import CollectorUsernameControl from "@/components/portfolio/CollectorUsernameControl";
import CollectorGalleryEditor from "@/components/portfolio/CollectorGalleryEditor";
import type { CatalogueVolume } from "@/lib/seriesCompletion";
import { trackPublicJourney } from "@/components/PublicJourneyTracker";
import { compareVolumes, parseEditionSearch } from "@/lib/editionSearchQuery";
import { canBeGoldFoil } from "@/lib/goldFoil";

const RECENT_HOLDINGS_LIMIT = 5;
const RECENT_SALES_LIMIT = 6;
const SNAPSHOT_HISTORY_LIMIT = 400;

// Read before the Supabase client clears the link's #...type=recovery hash.
const arrivedFromRecoveryLink = typeof window !== "undefined" && /type=recovery/.test(window.location.hash);

export default function PortfolioClient({ initialEditionId = "", authCovers = [] }: { initialEditionId?: string; authCovers?: AuthCover[] }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [mode, setMode] = useState<AuthMode>("sign-up");
  // True after arriving from a password-reset email: Supabase signs the
  // visitor in from the link, and they must choose a new password here.
  const [recovering, setRecovering] = useState(arrivedFromRecoveryLink);
  const [newPassword, setNewPassword] = useState("");
  const [recoveryMessage, setRecoveryMessage] = useState("");
  const [authMessage, setAuthMessage] = useState("");
  const [authPending, setAuthPending] = useState(false);
  const [signUpSentTo, setSignUpSentTo] = useState<string | null>(null);
  const [guardAuthSubmit] = useState(createSubmitGuard);
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [userId, setUserId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<PortfolioTabKey>("overview");
  const [valuesHidden, setValuesHidden] = useState(false);
  const [seriesCatalogue, setSeriesCatalogue] = useState<CatalogueVolume[]>([]);
  const [holdings, setHoldings] = useState<Holding[]>([]);
  const [metrics, setMetrics] = useState<SummaryMetric[]>([]);
  const [otherSaleCounts, setOtherSaleCounts] = useState<Map<string, number>>(new Map());
  const [recentSales, setRecentSales] = useState<RecentSaleActivity[]>([]);
  const [rates, setRates] = useState<FxRate[]>([]);
  const [snapshots, setSnapshots] = useState<PortfolioSnapshotPoint[]>([]);
  const [liveListings, setLiveListings] = useState<LiveListingActivity[]>([]);
  const [listingsLoading, setListingsLoading] = useState(false);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");
  const [query, setQuery] = useState("");
  const [suggestions, setSuggestions] = useState<HoldingEdition[]>([]);
  // The text the last finished search was for, so the form can say "no match"
  // instead of showing nothing while a collector wonders if it is broken.
  const [searched, setSearched] = useState<string | null>(null);
  const [selectedEdition, setSelectedEdition] = useState<HoldingEdition | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [quantity, setQuantity] = useState("1");
  const [purchasePrice, setPurchasePrice] = useState("");
  const { currency: displayCurrency } = useMarketCurrency();
  const [typedCurrency, setPurchaseCurrency] = useState<string | null>(null);
  // Until someone types one, what they paid is assumed to be in the currency they view the site in.
  const purchaseCurrency = typedCurrency ?? displayCurrency;
  const [purchaseDate, setPurchaseDate] = useState("");
  const [notes, setNotes] = useState("");
  const [isFirstPrint, setIsFirstPrint] = useState(false);
  const [isGoldFoil, setIsGoldFoil] = useState(false);
  const [gradingCompany, setGradingCompany] = useState("");
  const [gradeLabel, setGradeLabel] = useState("");
  const [saving, setSaving] = useState(false);

  async function loadPortfolio() {
    setLoading(true);
    const { data: sessionData } = await supabase.auth.getSession();
    const user = sessionData.session?.user;
    setUserEmail(user?.email ?? null);
    setUserId(user?.id ?? null);
    if (!user) {
      setHoldings([]);
      setMetrics([]);
      setOtherSaleCounts(new Map());
      setRecentSales([]);
      setRates([]);
      setSnapshots([]);
      setLoading(false);
      return;
    }
    const { data, error } = await supabase
      .from("portfolio_holdings")
      .select("id,edition_id,quantity,purchase_price,purchase_currency,purchase_date,notes,is_first_print,is_gold_foil,grading_company,grade_label,created_at,edition:manga_editions(id,title,series,volume_number,language,isbn_13,edition_statement,printing_number,variant_name,printing_of_edition_id,cover_image_url,cover_verification_status)")
      .order("created_at", { ascending: false });
    if (error) {
      setMessage("Your holdings could not be loaded. Please try again.");
      setLoading(false);
      return;
    }
    const nextHoldings = (data ?? []) as unknown as Array<Holding & { created_at: string }>;
    setHoldings(nextHoldings);

    const { data: snapshotData } = await supabase
      .from("portfolio_snapshots")
      .select("id,snapshot_at,display_currency,total_paid,total_evidence_value,gain_loss_amount,gain_loss_percent,holdings_total_count,holdings_valued_count,holdings_unvalued_count,trigger_reason")
      .order("snapshot_at", { ascending: true })
      .limit(SNAPSHOT_HISTORY_LIMIT);
    setSnapshots((snapshotData ?? []) as PortfolioSnapshotPoint[]);

    const ids = nextHoldings.map((holding) => holding.edition_id);
    if (!ids.length) {
      setMetrics([]);
      setOtherSaleCounts(new Map());
      setRecentSales([]);
      setRates([]);
      setLoading(false);
      return;
    }
    // Every catalogued volume of the series this collector has started, so
    // "you own 3 of 7" can be counted. Scoped to their own series rather than
    // the whole catalogue: it is the only part that can tell them anything,
    // and it keeps the query small as the catalogue grows.
    const ownedSeries = [...new Set(nextHoldings.map((holding) => holding.edition?.series).filter((series): series is string => Boolean(series)))];
    const { data: seriesData } = ownedSeries.length
      ? await supabase
        .from("manga_editions")
        .select("id,title,series,volume_number,language,cover_image_url,cover_verification_status")
        .in("series", ownedSeries)
        .eq("is_verified", true)
        .eq("record_kind", "publication")
      : { data: [] };
    setSeriesCatalogue(((seriesData ?? []) as Array<{ id: string; title: string | null; series: string | null; volume_number: string | null; language: string | null; cover_image_url: string | null; cover_verification_status: string | null }>).map((row) => ({
      id: row.id,
      title: row.title,
      series: row.series,
      volumeNumber: row.volume_number,
      language: row.language,
      coverImageUrl: row.cover_image_url,
      coverStatus: row.cover_verification_status,
    })));

    const publicationIds = [...new Set(nextHoldings.map((holding) => holding.edition?.printing_of_edition_id ?? holding.edition_id))];
    const { data: childrenData } = await supabase.from("manga_editions").select("id,printing_of_edition_id").in("printing_of_edition_id", publicationIds);
    const children = (childrenData ?? []) as Array<{ id: string; printing_of_edition_id: string | null }>;
    const { publicationByMember } = resolvePublicationFamily(nextHoldings, children);
    const familyIds = familyIdsFor(nextHoldings, publicationIds, children);

    const { data: salesData } = familyIds.length
      ? await supabase
        .from("price_observations")
        .select("edition_id,sale_price,currency,sold_date,print_classification,known_printing_number,listing_title,grading_company,grade_label,grading_reviewed_at")
        .in("edition_id", familyIds)
        .eq("sale_status", "confirmed")
        .eq("match_status", "verified_match")
      : { data: [] };
    const sales = (salesData ?? []) as ValuationSale[];

    const { metrics: nextMetrics, otherSaleCounts: nextOtherCounts } = computeEditionMetrics(nextHoldings, sales, publicationByMember);
    setMetrics(nextMetrics);
    setOtherSaleCounts(nextOtherCounts);

    // For activity display, a sale on a family member (e.g. a print-run
    // child) is shown under whichever of the user's own holdings represents
    // that same publication — never a raw internal id the user never chose.
    const holdingByPublicationId = new Map<string, Holding>();
    for (const holding of nextHoldings) {
      const publicationId = holding.edition?.printing_of_edition_id ?? holding.edition_id;
      if (!holdingByPublicationId.has(publicationId)) holdingByPublicationId.set(publicationId, holding);
    }
    const nextRecentSales: RecentSaleActivity[] = [...sales]
      .sort((a, b) => (b.sold_date ?? "").localeCompare(a.sold_date ?? ""))
      .flatMap((sale) => {
        const publicationId = publicationByMember.get(sale.edition_id) ?? sale.edition_id;
        const holding = holdingByPublicationId.get(publicationId);
        if (!holding) return [];
        return [{
          editionId: holding.edition_id,
          editionTitle: holding.edition?.title ?? null,
          salePrice: sale.sale_price,
          currency: sale.currency,
          soldDate: sale.sold_date,
          classification: sale.print_classification,
        }];
      })
      .slice(0, RECENT_SALES_LIMIT);
    setRecentSales(nextRecentSales);

    const rateCurrencies = [...new Set(["GBP", "USD", "EUR",
      ...nextHoldings.flatMap((holding) => holding.purchase_currency ? [holding.purchase_currency] : []),
      ...nextMetrics.map((metric) => metric.currency),
    ])];
    const { data: fxRatesData } = await supabase
      .from("exchange_rates")
      .select("rate_date, currency, rate_per_eur, source_name, source_url")
      .in("currency", rateCurrencies)
      .order("rate_date", { ascending: true })
      .limit(2000);
    setRates((fxRatesData ?? []) as FxRate[]);
    setLoading(false);
  }

  useEffect(() => {
    queueMicrotask(() => { void loadPortfolio(); });
    const { data: listener } = supabase.auth.onAuthStateChange((event) => {
      if (event === "PASSWORD_RECOVERY") setRecovering(true);
      void loadPortfolio();
    });
    return () => listener.subscription.unsubscribe();
  }, []);

  // Scout listings for the user's own editions — a separate, lightweight
  // call (not the anon Supabase client) since scout_listing_leads needs
  // elevated access; the same data is already public on each edition page.
  const holdingEditionIds = useMemo(() => [...new Set(holdings.map((holding) => holding.edition_id))], [holdings]);
  useEffect(() => {
    if (!holdingEditionIds.length) return;
    const controller = new AbortController();
    queueMicrotask(() => setListingsLoading(true));
    const editionIds = holdingEditionIds;
    fetch("/api/portfolio-activity", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ editionIds }),
      signal: controller.signal,
    })
      .then(async (response) => {
        const result = await response.json() as { listings?: Array<{ id: string; editionId: string; editionTitle: string | null; listingTitle: string; sourceListingUrl: string; listingPrice: number | null; currency: string | null }> };
        setLiveListings(result.listings ?? []);
      })
      .catch((error) => {
        if ((error as Error).name !== "AbortError") setLiveListings([]);
      })
      .finally(() => setListingsLoading(false));
    return () => controller.abort();
  }, [holdingEditionIds]);
  // holdingEditionIds only ever shrinks to empty when every holding is
  // removed, at which point liveListings would otherwise show stale data
  // from before — derive the displayed value instead of clearing it via a
  // second effect.
  const visibleLiveListings = holdingEditionIds.length ? liveListings : [];

  useEffect(() => {
    if (!userEmail || query.trim().length < 2 || selectedEdition) {
      return;
    }
    const searchFor = query.trim();
    const parsed = parseEditionSearch(searchFor);
    const timer = window.setTimeout(async () => {
      let request = supabase
        .from("manga_editions")
        .select("id,title,series,volume_number,language,isbn_13,edition_statement,printing_number,variant_name,printing_of_edition_id")
        .eq("is_verified", true)
        .eq("record_kind", "publication");
      if (parsed.isbn) request = request.ilike("isbn_13", `%${parsed.isbn}%`);
      // Every word must appear in the title or the series (one filter: AND of ORs).
      if (parsed.words.length) request = request.or(`and(${parsed.words.map((word) => `or(title.ilike.%${word}%,series.ilike.%${word}%)`).join(",")})`);
      if (parsed.volume) request = request.eq("volume_number", parsed.volume);
      // Only One Piece had this cover, so the search can ask for it directly.
      if (parsed.goldFoil) request = request.eq("series", "One Piece").eq("language", "English");
      const { data, error } = await request.limit(parsed.goldFoil ? 200 : 40);
      const found = ((data ?? []) as HoldingEdition[])
        .filter((edition) => !parsed.goldFoil || canBeGoldFoil(edition))
        .sort((a, b) => (a.series ?? a.title ?? "").localeCompare(b.series ?? b.title ?? "") || compareVolumes(a.volume_number, b.volume_number));
      setSuggestions(found);
      setSearched(error ? null : searchFor);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [query, selectedEdition, userEmail]);

  // Arriving from an edition page (/portfolio?edition=...) opens the add form
  // for that edition once. Without the ref, saving or closing the form
  // cleared selectedEdition, this effect ran again and reopened the same
  // form, so the visitor could never leave it.
  const requestedEditionHandled = useRef(false);
  useEffect(() => {
    if (!userEmail || !initialEditionId || selectedEdition || editingId || requestedEditionHandled.current) return;
    requestedEditionHandled.current = true;
    const url = new URL(window.location.href);
    if (url.searchParams.has("edition")) { url.searchParams.delete("edition"); window.history.replaceState(null, "", url.pathname + url.search + url.hash); }
    const loadRequestedEdition = async () => {
      const { data } = await supabase
        .from("manga_editions")
        .select("id,title,series,volume_number,language,isbn_13,edition_statement,printing_number,variant_name,printing_of_edition_id")
        .eq("id", initialEditionId)
        .eq("is_verified", true)
        .maybeSingle();
      if (data) { setSelectedEdition(data as HoldingEdition); setModalOpen(true); }
    };
    void loadRequestedEdition();
  }, [editingId, initialEditionId, selectedEdition, userEmail]);

  const metricsByEdition = useMemo(() => {
    const mapped = new Map<string, SummaryMetric[]>();
    for (const metric of metrics) mapped.set(metric.edition_id, [...(mapped.get(metric.edition_id) ?? []), metric]);
    return mapped;
  }, [metrics]);

  const recentHoldingsActivity: RecentHoldingActivity[] = useMemo(() => (
    (holdings as Array<Holding & { created_at?: string }>)
      .filter((holding) => holding.created_at)
      .slice(0, RECENT_HOLDINGS_LIMIT)
      .map((holding) => ({ holdingId: holding.id, editionId: holding.edition_id, editionTitle: holding.edition?.title ?? null, addedAt: holding.created_at as string }))
  ), [holdings]);

  function resetForm() {
    setSelectedEdition(null); setEditingId(null); setQuery(""); setSuggestions([]); setQuantity("1"); setPurchasePrice(""); setPurchaseCurrency(null); setPurchaseDate(""); setNotes(""); setIsFirstPrint(false); setIsGoldFoil(false); setGradingCompany(""); setGradeLabel(""); setMessage("");
  }

  function openAddModal() {
    resetForm();
    setModalOpen(true);
  }

  function closeModal() {
    setModalOpen(false);
    resetForm();
  }

  async function submitAuth(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await guardAuthSubmit(async () => {
      setAuthPending(true);
      setAuthMessage("");
      try {
        await runAuthRequest();
      } finally {
        setAuthPending(false);
      }
    });
  }

  async function runAuthRequest() {
    if (mode === "sign-up") {
      const submittedEmail = email;
      const destination = `${window.location.origin}/portfolio${initialEditionId ? `?edition=${encodeURIComponent(initialEditionId)}` : ""}`;
      const { data, error } = await supabase.auth.signUp({ email: submittedEmail, password, options: { emailRedirectTo: destination } });
      const outcome = signUpOutcome(error, Boolean(data.session));
      if (outcome.kind === "error") setAuthMessage(outcome.message);
      else if (outcome.kind === "signed-in") setAuthMessage("Your account is ready.");
      else setSignUpSentTo(submittedEmail);
      return;
    }
    if (mode === "forgot") {
      const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${window.location.origin}/portfolio` });
      // Same message whether or not the address has an account, so the form
      // cannot be used to find out who is signed up.
      setAuthMessage(error ? error.message : "If an account uses that email, a reset link is on its way. Check your inbox and spam folder.");
      return;
    }
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) setAuthMessage(error.message);
  }

  async function saveNewPassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setRecoveryMessage("");
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    if (error) { setRecoveryMessage(error.message); return; }
    setNewPassword("");
    setRecovering(false);
    setMessage("Your password has been changed.");
  }

  // Fires a snapshot in the background after a holding changes -- no button,
  // no loading state, no visible step. Best-effort: the holding CRUD above
  // has already succeeded and is already reflected in the live-computed
  // value on screen regardless of whether this call succeeds.
  async function triggerBackgroundSnapshot(reason: "holding_added" | "holding_updated" | "holding_removed") {
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData.session?.access_token;
      if (!token) return;
      await fetch("/api/portfolio-snapshot", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ reason }),
      });
    } catch {
      // Ignored -- see comment above.
    }
  }

  async function saveHolding(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedEdition) { setMessage("Choose a RAR edition first."); return; }
    const nextQuantity = Number(quantity);
    const nextPrice = purchasePrice.trim() ? Number(purchasePrice) : null;
    if (!Number.isInteger(nextQuantity) || nextQuantity < 1 || (nextPrice !== null && (!Number.isFinite(nextPrice) || nextPrice < 0))) {
      setMessage("Use a whole quantity and a valid non-negative purchase price."); return;
    }
    setSaving(true); setMessage("");
    const wasEditing = Boolean(editingId);
    const values = { edition_id: selectedEdition.id, quantity: nextQuantity, purchase_price: nextPrice, purchase_currency: nextPrice === null ? null : purchaseCurrency.toUpperCase(), purchase_date: purchaseDate || null, notes: notes.trim() || null, is_first_print: isFirstPrint, is_gold_foil: isGoldFoil, grading_company: gradingCompany && gradeLabel ? gradingCompany : null, grade_label: gradingCompany && gradeLabel ? gradeLabel : null, updated_at: new Date().toISOString() };
    const result = editingId ? await supabase.from("portfolio_holdings").update(values).eq("id", editingId) : await supabase.from("portfolio_holdings").insert(values);
    if (result.error) setMessage(result.error.code === "23505" ? "This edition is already in your portfolio. Edit that holding instead." : "Your holding could not be saved.");
    else {
      if (!wasEditing) trackPublicJourney("shelf_add");
      setModalOpen(false); resetForm(); await loadPortfolio();
      void triggerBackgroundSnapshot(wasEditing ? "holding_updated" : "holding_added");
    }
    setSaving(false);
  }

  function editHolding(holding: Holding) {
    if (!holding.edition) return;
    setSelectedEdition(holding.edition); setEditingId(holding.id); setQuantity(String(holding.quantity)); setPurchasePrice(holding.purchase_price?.toString() ?? ""); setPurchaseCurrency(holding.purchase_currency ?? null); setPurchaseDate(holding.purchase_date ?? ""); setNotes(holding.notes ?? ""); setIsFirstPrint(holding.is_first_print); setIsGoldFoil(holding.is_gold_foil); setGradingCompany(readCopyGrading(holding)?.company ?? ""); setGradeLabel(readCopyGrading(holding)?.grade ?? ""); setQuery(""); setSuggestions([]); setMessage(""); setModalOpen(true);
  }

  async function removeHolding(id: string) {
    if (!window.confirm("Remove this holding from your portfolio?")) return;
    const { error } = await supabase.from("portfolio_holdings").delete().eq("id", id);
    if (error) setMessage("This holding could not be removed.");
    else {
      if (editingId === id) closeModal();
      await loadPortfolio();
      void triggerBackgroundSnapshot("holding_removed");
    }
  }

  async function signOut() { await supabase.auth.signOut(); resetForm(); }

  return <main className="portfolio-page public-page">
    <PublicHeader />

    {userEmail && recovering ? (
      <form className="portfolio-auth-form portfolio-recovery-form" onSubmit={saveNewPassword}>
        <p className="eyebrow">Choose a new password</p>
        <label>New password<input type="password" required minLength={6} value={newPassword} onChange={(event) => setNewPassword(event.target.value)} autoComplete="new-password" /></label>
        <button type="submit">Save new password</button>
        {recoveryMessage ? <p role="status">{recoveryMessage}</p> : null}
      </form>
    ) : null}

    {userEmail ? (
      <div className="portfolio-account-bar">
        {userId ? <CollectorUsernameControl userId={userId} /> : null}
        <Link className="portfolio-signout" href="/portfolio/anilist">Import from AniList</Link>
        <button className="portfolio-signout" onClick={() => void signOut()}>Sign out</button>
      </div>
    ) : null}

    {!userEmail ? (
      <PortfolioAuth authMessage={authMessage} authPending={authPending} signUpSentTo={signUpSentTo} authCovers={authCovers} email={email} initialEditionId={initialEditionId} mode={mode} onSubmit={submitAuth} password={password} setEmail={setEmail} setMode={setMode} setPassword={setPassword} />
    ) : (
      <>
        {userId && !loading ? <CollectorGalleryEditor userId={userId} holdings={holdings} /> : null}
        {/* A visual privacy screen, not a security boundary: it blurs every
            money figure so the page can be screenshotted or shared on a call
            without exposing what the collection is worth. */}
        <section className={`portfolio-content${valuesHidden ? " portfolio-values-hidden" : ""}`}>
          <div className="portfolio-content-head">
            <PortfolioTabs active={activeTab} onChange={setActiveTab} />
            <button
              aria-pressed={valuesHidden}
              className="portfolio-privacy-toggle"
              onClick={() => setValuesHidden((hidden) => !hidden)}
              type="button"
            >
              {valuesHidden ? "Show values" : "Hide values"}
            </button>
          </div>

          {activeTab === "overview" ? (
            <OverviewTab
              holdings={holdings}
              liveListings={visibleLiveListings}
              listingsLoading={listingsLoading}
              metricsByEdition={metricsByEdition}
              onAddClick={openAddModal}
              rates={rates}
              recentHoldings={recentHoldingsActivity}
              recentSales={recentSales}
              seriesCatalogue={seriesCatalogue}
              snapshots={snapshots}
            />
          ) : null}

          {activeTab === "holdings" ? (
            <HoldingsTab
              holdings={holdings}
              loading={loading}
              metricsByEdition={metricsByEdition}
              onAddClick={openAddModal}
              onEdit={editHolding}
              onRemove={(id) => void removeHolding(id)}
              otherSaleCounts={otherSaleCounts}
              rates={rates}
            />
          ) : null}

          {activeTab === "wishlist" ? (
            <WishListTab onShelfChanged={() => { void loadPortfolio(); void triggerBackgroundSnapshot("holding_added"); }} />
          ) : null}

          {activeTab === "performance" ? (
            <PerformanceTab rates={rates} snapshots={snapshots} />
          ) : null}
        </section>

        <HoldingModal
          editingId={editingId}
          message={message}
          notes={notes}
          onChangeEdition={() => { setSelectedEdition(null); setIsGoldFoil(false); setQuery(""); }}
          onClose={closeModal}
          onSelectEdition={(edition) => { setSelectedEdition(edition); setIsGoldFoil(Boolean(parseEditionSearch(query).goldFoil) && canBeGoldFoil(edition)); setSuggestions([]); setQuery(""); }}
          onSubmit={saveHolding}
          open={modalOpen}
          purchaseCurrency={purchaseCurrency}
          purchaseDate={purchaseDate}
          purchasePrice={purchasePrice}
          quantity={quantity}
          query={query}
          saving={saving}
          selectedEdition={selectedEdition}
          isFirstPrint={isFirstPrint}
          setIsFirstPrint={setIsFirstPrint}
          isGoldFoil={isGoldFoil}
          setIsGoldFoil={setIsGoldFoil}
          gradingCompany={gradingCompany}
          setGradingCompany={setGradingCompany}
          gradeLabel={gradeLabel}
          setGradeLabel={setGradeLabel}
          setNotes={setNotes}
          setPurchaseCurrency={setPurchaseCurrency}
          setPurchaseDate={setPurchaseDate}
          setPurchasePrice={setPurchasePrice}
          setQuantity={setQuantity}
          setQuery={setQuery}
          suggestions={suggestions}
          noMatchFor={searched !== null && searched === query.trim() && !suggestions.length ? searched : null}
        />
      </>
    )}
  </main>;
}
