import { Fragment } from "react";
import Link from "next/link";
import DisplayPrice from "@/components/DisplayPrice";
import PriceCheck, { type PriceCheckBook } from "@/components/PriceCheck";
import PublicHeader from "@/components/PublicHeader";
import EditionCover from "@/components/EditionCover";
import BookFaces from "@/app/design-concept/collector/BookFaces";
import GalleryShowcase from "@/components/GalleryShowcase";
import ShowcaseRun from "@/components/ShowcaseRun";
import { amountsByCurrency, comparisonGroup, convertSale, median, type AmountsByCurrency, type FxRate } from "@/lib/fx";
import { englishTitle, isJapaneseEdition } from "@/lib/editionDisplay";
import { buildPriceSeries, type SeriesSale } from "@/lib/priceSeries";
import { MIN_COMPARABLE_SALES } from "@/lib/printClassification";
import { readCompleteRows } from "@/lib/readCompleteRows";
import { supabase } from "@/lib/supabase";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";
import { selectHomeLiveListings, type HomeListingCard, type HomeListingEdition, type HomeListingLead, type HomeListingProfile } from "@/lib/homeLiveListings";
import HomeLiveListingsRail from "@/components/HomeLiveListingsRail";
import HomeCatalogueSearch from "@/components/HomeCatalogueSearch";
import "@/app/design-concept/style.css";
import "@/app/design-concept/collector/in-hand.css";

type ConceptEdition = {
  id: string;
  title: string | null;
  series: string | null;
  volume_number: string | null;
  language: string | null;
  publisher: string | null;
  cover_image_url: string | null;
  cover_verification_status: string | null;
};

type ConceptSale = SeriesSale & { id: string; edition_id: string };

const preferredSeries = [
  "One Piece", "Hunter x Hunter", "Dragon Ball", "Naruto", "Berserk", "Bleach",
  "Jujutsu Kaisen", "Chainsaw Man", "Slam Dunk", "Black Clover", "Demon Slayer",
  "Attack on Titan", "Fullmetal Alchemist", "Kagurabachi", "Frieren",
];

/** A 3D book for standing inside the rendered cabinet, as in the real gallery. */
function cabinetBook(edition: ConceptEdition) {
  return <span className="rar-cabinet-book" data-binding={isJapaneseEdition(edition) ? "rtl" : "ltr"}>
    <BookFaces coverUrl={edition.cover_image_url} alt={`Cover of ${edition.title || edition.series || "this publication"}`} />
  </span>;
}

function cover(edition: ConceptEdition, className = "") {
  return <EditionCover
    className={className}
    imageStatus={edition.cover_verification_status}
    imageUrl={edition.cover_image_url}
    language={edition.language}
    series={edition.series}
    title={edition.title}
    volumeNumber={edition.volume_number}
  />;
}

function saleDay(date: string | null) {
  return date ? new Date(`${date}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" }) : "";
}

type TopSale = { sale: ConceptSale; edition: ConceptEdition; amounts: AmountsByCurrency; change: number | null };

// One card: the cover, what it sold for, and how that compares with what the
// edition usually sells for: the median of its earlier sales of the same kind
// (raw, each grade and gold foil kept apart, first prints only against first
// prints). Against just the last sale, one cheap copy made the next look like
// a 139% rise.
// "Series Vol. N" on every card, whatever the edition's own title looks like
// ("DEATH NOTE 2", "Bleach, Vol. 1: Strawberry and the Soul Reapers", none).
function shortName(edition: ConceptEdition) {
  return edition.series && edition.volume_number ? `${edition.series} Vol. ${edition.volume_number}` : englishTitle(edition) ?? editionName(edition);
}

function saleCard({ sale, edition, amounts, change }: TopSale) {
  const kind = comparisonGroup(sale).grading;
  return <Link className="rar-concept-sale-card" href={`/edition/${edition.id}`} key={sale.id}>
    <div className="rar-concept-sale-card-cover">{cover(edition)}</div>
    <strong className="rar-concept-sale-card-price"><DisplayPrice amounts={amounts} currency={sale.currency} value={sale.sale_price} /></strong>
    <span className="rar-concept-sale-card-name">{shortName(edition)}{isJapaneseEdition(edition) ? <i className="edition-jp-tag">JP</i> : null}</span>
    <small>{[edition.publisher, saleDay(sale.sold_date)].filter(Boolean).join(" · ")}{kind !== "Raw" ? ` · ${kind.replace(/^Graded · /, "")}` : ""}</small>
    <small className={change === null ? "" : change >= 0 ? "is-up" : "is-down"}>
      {change === null ? "" : `${change >= 0 ? "▲" : "▼"} ${Math.abs(Math.round(change))}% ${change >= 0 ? "above" : "below"} usual`}
    </small>
  </Link>;
}

function editionName(edition: ConceptEdition) {
  return edition.series || edition.title || "Manga edition";
}

function editionMeta(edition: ConceptEdition) {
  return [edition.volume_number ? `Vol. ${edition.volume_number}` : null, edition.language, edition.publisher]
    .filter(Boolean).join(" · ");
}

async function getHomeLiveListings(): Promise<HomeListingCard[]> {
  const admin = getSupabaseAdmin();
  const now = new Date();
  const cutoff = new Date(now.getTime() - 48 * 60 * 60 * 1000).toISOString();
  // Only listings from searches that are switched on. Picking the latest 300
  // first and filtering after left 3 cards the day Scout was cut to the
  // checklist (15 Dec 2026): most recent listings were from searches now off.
  const { data: activeData, error: activeError } = await admin.from("marketplace_search_profiles")
    .select("id,source:sources!inner(name)").eq("is_active", true).eq("source.name", "eBay Sold").limit(1000);
  const activeIds = ((activeData ?? []) as Array<{ id: string }>).map((profile) => profile.id);
  if (activeError || !activeIds.length) return [];
  let leadQuery = admin.from("scout_listing_leads")
    .select("id,external_id,profile_id,review_status,source_listing_url,listing_title,listing_price,currency,item_end_at,last_seen_at");
  // A long id list would overflow the request URL; past that, filter after.
  if (activeIds.length <= 300) leadQuery = leadQuery.in("profile_id", activeIds);
  const { data: leadData, error: leadError } = await leadQuery
    .in("review_status", ["new", "watching"]).gte("last_seen_at", cutoff)
    .or(`item_end_at.gt.${now.toISOString()},item_end_at.is.null`)
    .order("last_seen_at", { ascending: false }).limit(1000);
  if (leadError || !leadData?.length) return [];
  const leads = leadData as HomeListingLead[];
  const profileIds = [...new Set(leads.map((lead) => lead.profile_id))];
  const profilePages = await Promise.all(Array.from({ length: Math.ceil(profileIds.length / 150) }, (_, index) =>
    admin.from("marketplace_search_profiles").select("id,edition_id,is_active,source:sources!inner(name)")
      .in("id", profileIds.slice(index * 150, (index + 1) * 150))
      .eq("is_active", true).eq("source.name", "eBay Sold")));
  if (profilePages.some((page) => page.error)) return [];
  const profiles = profilePages.flatMap((page) => (page.data ?? []) as unknown as HomeListingProfile[]);
  const editionIds = [...new Set(profiles.map((profile) => profile.edition_id))];
  if (!editionIds.length) return [];
  const editionPages = await Promise.all(Array.from({ length: Math.ceil(editionIds.length / 150) }, (_, index) =>
    admin.from("manga_editions")
      .select("id,title,series,volume_number,language,publisher,format,isbn_13,cover_image_url,cover_verification_status,variant_name,edition_statement")
      .in("id", editionIds.slice(index * 150, (index + 1) * 150))
      .eq("is_verified", true).eq("record_kind", "publication")
      .eq("cover_verification_status", "verified").not("cover_image_url", "is", null)));
  if (editionPages.some((page) => page.error)) return [];
  const editions = editionPages.flatMap((page) => (page.data ?? []) as HomeListingEdition[]);
  return selectHomeLiveListings(leads, profiles, editions, now, 20);
}

export default async function ConceptExperience() {
  const editionColumns = "id,title,series,volume_number,language,publisher,cover_image_url,cover_verification_status";
  const [liveListings, { data: catalogueData }, recordedSales, { data: rateData }, { data: spotlight }, { data: printRuns }] = await Promise.all([
    getHomeLiveListings(),
    supabase.from("manga_editions").select(editionColumns)
      .eq("is_verified", true).eq("record_kind", "publication")
      .eq("cover_verification_status", "verified").not("cover_image_url", "is", null)
      .limit(500),
    // Every verified sale, a page at a time: one capped read missed the oldest.
    readCompleteRows<ConceptSale>("homepage sales", (from, to) => supabase.from("price_observations")
      .select("id,edition_id,sold_date,sale_price,currency,listing_title,grading_company,grade_label,grading_reviewed_at,print_classification,known_printing_number")
      .eq("sale_status", "confirmed").eq("match_status", "verified_match")
      .not("source_listing_url", "is", null).order("sold_date", { ascending: false }).order("id").range(from, to)).catch(() => [] as ConceptSale[]),
    // Newest first, so this week's rates are never the ones a cap cuts off.
    supabase.from("exchange_rates").select("rate_date,currency,rate_per_eur,source_name,source_url")
      .order("rate_date", { ascending: false }).limit(1000),
    getSupabaseAdmin().from("homepage_feature_selections").select("edition_id")
      .eq("slot", "edition_of_week").order("selected_at", { ascending: false }).limit(1).maybeSingle(),
    supabase.from("manga_editions").select("id,printing_of_edition_id").eq("is_verified", true).not("printing_of_edition_id", "is", null).limit(1000),
  ]);
  const now = new Date().getTime();
  const rates = (rateData ?? []) as FxRate[];
  const inPounds = (sale: ConceptSale) => convertSale(sale, "GBP", rates)?.converted_price ?? null;
  const salesByEdition = new Map<string, ConceptSale[]>();
  // Some sales sit on a print-run record of a book; they belong to the book itself, as on its page.
  const bookOf = new Map(((printRuns ?? []) as Array<{ id: string; printing_of_edition_id: string }>).map((run) => [run.id, run.printing_of_edition_id]));
  const sales = recordedSales.map((sale) => ({ ...sale, edition_id: bookOf.get(sale.edition_id) ?? sale.edition_id }));
  for (const sale of sales) salesByEdition.set(sale.edition_id, [...(salesByEdition.get(sale.edition_id) ?? []), sale]);

  const withCovers = ((catalogueData ?? []) as ConceptEdition[]).filter((row) => row.cover_image_url);
  const gallery = [...withCovers].sort((a, b) => {
    const rank = (row: ConceptEdition) => preferredSeries.findIndex((name) => row.series?.toLowerCase() === name.toLowerCase());
    const left = rank(a); const right = rank(b);
    // Within a series, the first card shown is its plain Vol. 1: omnibus and
    // collected editions last, then lowest volume, English before Japanese.
    const omnibus = (row: ConceptEdition) => /omnibus|\d+\s*-?\s*in\s*-?\s*1|box set|collection/i.test(row.title ?? "") ? 1 : 0;
    const volume = (row: ConceptEdition) => Number.parseFloat(row.volume_number ?? "") || 999;
    return (left < 0 ? 999 : left) - (right < 0 ? 999 : right)
      || omnibus(a) - omnibus(b)
      || volume(a) - volume(b)
      || Number(a.language !== "English") - Number(b.language !== "English");
  });
  const onePerSeries = (editions: ConceptEdition[]) => {
    const seen = new Set<string>();
    return editions.filter((edition) => {
      const key = (edition.series || edition.title || edition.id).toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  };
  const featured = onePerSeries(gallery).slice(0, 12);
  // The popular grid shows only editions with a price chart, as on the edition page.
  const hasChart = (edition: ConceptEdition) => buildPriceSeries(salesByEdition.get(edition.id) ?? []).some((group) => group.chartable);
  const popular = onePerSeries(gallery.filter(hasChart)).slice(0, 8);

  // The week's five biggest verified sales, compared in pounds.
  const weekStart = new Date(now - 7 * 86_400_000).toISOString().slice(0, 10);
  const biggest = sales
    .filter((sale) => sale.sold_date && sale.sold_date >= weekStart)
    .map((sale) => ({ sale, pounds: inPounds(sale) }))
    .filter((entry): entry is { sale: ConceptSale; pounds: number } => entry.pounds !== null)
    .sort((a, b) => b.pounds - a.pounds).slice(0, 5);

  // Price check: books whose ungraded copies sell for the most, with enough
  // sales to say something. A different set each day, always including staff's pick.
  const spotlightId = spotlight?.edition_id as string | undefined;
  const ungraded = (editionId: string) => buildPriceSeries(salesByEdition.get(editionId) ?? [])
    .filter((group) => !group.graded).sort((a, b) => b.sales.length - a.sales.length)[0];
  const priced = [...salesByEdition.keys()].flatMap((id) => {
    const group = ungraded(id);
    if (!group || group.sales.length < MIN_COMPARABLE_SALES + 1 || new Set(group.sales.map((sale) => sale.sold_date)).size < MIN_COMPARABLE_SALES) return [];
    const typical = median(group.sales.map(inPounds).filter((value): value is number => value !== null));
    return typical === null ? [] : [{ id, typical }];
  }).sort((a, b) => b.typical - a.typical).slice(0, 60);

  const neededIds = [...new Set([...biggest.map((entry) => entry.sale.edition_id), ...priced.map((entry) => entry.id), ...(spotlightId ? [spotlightId] : [])])];
  const { data: neededData } = neededIds.length
    ? await supabase.from("manga_editions").select(editionColumns).in("id", neededIds) : { data: [] };
  const editionById = new Map(((neededData ?? []) as ConceptEdition[]).map((edition) => [edition.id, edition]));

  const topSales: TopSale[] = biggest.flatMap(({ sale, pounds }) => {
    const edition = editionById.get(sale.edition_id);
    if (!edition) return [];
    const kind = comparisonGroup(sale).key;
    const earlier = (salesByEdition.get(sale.edition_id) ?? [])
      .filter((other) => other.sold_date && sale.sold_date && other.sold_date < sale.sold_date && comparisonGroup(other).key === kind
        && (other.print_classification === "first_print_proven") === (sale.print_classification === "first_print_proven"))
      .map(inPounds).filter((value): value is number => value !== null);
    const usual = earlier.length >= MIN_COMPARABLE_SALES ? median(earlier) : null;
    return [{ sale, edition, amounts: amountsByCurrency(sale, rates), change: usual ? ((pounds - usual) / usual) * 100 : null }];
  });

  const shown = (edition: ConceptEdition | undefined): edition is ConceptEdition => Boolean(edition?.cover_image_url && edition.cover_verification_status === "verified");
  const pool = onePerSeries(priced.map((entry) => editionById.get(entry.id)).filter(shown)).slice(0, 20);
  // One book from each fifth of the pool, so every day runs from dear to ordinary.
  const day = Math.floor(now / 86_400_000);
  const tier = Math.max(1, Math.floor(pool.length / 5));
  const todays = Array.from({ length: 5 }, (_, index) => pool[index * tier + day % tier]).filter(Boolean);
  const staffPick = spotlightId ? editionById.get(spotlightId) : undefined;
  const typicalOf = (edition: ConceptEdition) => priced.find((entry) => entry.id === edition.id)?.typical ?? 0;
  const checkEditions = onePerSeries([...(shown(staffPick) && ungraded(staffPick.id) ? [staffPick] : []), ...todays]).slice(0, 5)
    .sort((a, b) => typicalOf(b) - typicalOf(a));
  const priceCheck: PriceCheckBook[] = checkEditions.map((edition) => {
    const group = ungraded(edition.id)!;
    return {
      id: edition.id, title: edition.title, series: edition.series, volumeNumber: edition.volume_number,
      language: edition.language, publisher: edition.publisher, coverUrl: edition.cover_image_url, coverStatus: edition.cover_verification_status,
      name: shortName(edition), japanese: isJapaneseEdition(edition), printing: group.label,
      sales: group.sales.map((sale) => ({ date: String(sale.sold_date), amounts: amountsByCurrency(sale, rates) })),
    };
  });

  // The homepage preview is the top of a real gallery cabinet: one series run
  // in the wide case and a single book either side. Covers are real RAR catalogue covers; the collector is
  // fictional, so which volumes "they" are missing is illustrative.
  const showcaseRun = (() => {
    const groups = new Map<string, ConceptEdition[]>();
    for (const edition of withCovers) {
      const volume = Number(edition.volume_number);
      if (!edition.series || !Number.isInteger(volume) || volume < 1 || volume > 6) continue;
      const key = [edition.series, edition.language, edition.publisher].join("::").toLowerCase();
      groups.set(key, [...(groups.get(key) ?? []), edition]);
    }
    const rank = (series: string) => { const at = preferredSeries.findIndex((name) => name.toLowerCase() === series.toLowerCase()); return at < 0 ? 999 : at; };
    const best = [...groups.values()]
      .map((editions) => [...new Map(editions.map((edition) => [Number(edition.volume_number), edition])).values()].sort((a, b) => Number(a.volume_number) - Number(b.volume_number)))
      .filter((editions) => editions.length >= 4 && Number(editions[0].volume_number) === 1)
      .sort((a, b) => rank(a[0].series ?? "") - rank(b[0].series ?? "") || b.length - a.length)[0];
    if (!best) return null;
    const vols = best.slice(0, 6);
    // Leave the second-to-last volume out so the preview shows a gap.
    const missing = vols.length >= 4 ? Number(vols[vols.length - 2].volume_number) : null;
    return {
      series: best[0].series ?? "Series",
      line: [best[0].publisher, best[0].language].filter(Boolean).join(" · "),
      slots: vols.map((edition) => ({ volume: Number(edition.volume_number), edition: Number(edition.volume_number) === missing ? null : edition })),
    };
  })();
  const showcaseSingles = featured.filter((edition) => edition.cover_image_url && edition.cover_verification_status === "verified" && edition.series?.toLowerCase() !== showcaseRun?.series.toLowerCase()).slice(0, showcaseRun ? 2 : 3);
  const showcaseCases = showcaseSingles.map((edition, index) => ({ edition, at: (showcaseRun ? ["left", "right"] : ["main", "left", "right"])[index] }));
  const today = new Date().toISOString().slice(0, 10);
  const listings = liveListings.map((listing) => ({ ...listing, amounts: amountsByCurrency({ sale_price: listing.askingPrice, currency: listing.currency, sold_date: today, grading_company: null, grade_label: null }, rates) }));

  return (
    <main className="rar-concept">
      <PublicHeader />

      <section className="rar-concept-hero rar-concept-container" id="home">
        <div className="rar-concept-hero-copy">
          <p className="rar-concept-kicker">THE HOME FOR MANGA COLLECTORS</p>
          <h1>All your manga.<br /><em>One shelf.</em></h1>
          <p className="rar-concept-hero-tagline">Track what you own, share your collection, verified sale prices. <strong>Free.</strong></p>
          <div className="rar-concept-actions">
            <Link className="rar-concept-button is-primary" href="/portfolio">Start your shelf <span aria-hidden="true">↗</span></Link>
            <Link className="rar-concept-button is-secondary" href="/demo#gallery">See an example</Link>
          </div>
          <HomeCatalogueSearch />
        </div>
        <div className="rar-concept-hero-shelf">
          <GalleryShowcase>
            {showcaseRun ? <div className="rar-cabinet-case is-main">
              <ShowcaseRun volumes={showcaseRun.slots.map((slot) => ({ volume: slot.volume, missing: !slot.edition }))}>
                {showcaseRun.slots.map((slot) => <Fragment key={slot.volume}>{slot.edition ? cabinetBook(slot.edition) : null}</Fragment>)}
              </ShowcaseRun>
            </div> : null}
            {showcaseCases.map(({ at, edition }) => <div className={`rar-cabinet-case is-${at}`} key={edition.id}>
              <div className="rar-cabinet-single">{cabinetBook(edition)}</div>
            </div>)}
            {showcaseRun ? <p className="rar-cabinet-plaque is-main"><strong>{showcaseRun.series}</strong><span>{showcaseRun.slots.filter((slot) => slot.edition).length} of {showcaseRun.slots.length}</span></p> : null}
            {showcaseCases.map(({ at, edition }) => <p className={`rar-cabinet-plaque is-${at}`} key={edition.id}><strong>{edition.series ?? edition.title}</strong></p>)}
          </GalleryShowcase>
        </div>
      </section>

      {topSales.length ? <section className="rar-concept-sales" id="sales">
        <div className="rar-concept-container">
          <div className="rar-concept-sales-card">
            <div className="rar-concept-section-heading"><div><p className="rar-concept-kicker">VERIFIED SALES</p><h2>Biggest sales this week.</h2></div><Link href="/browse?evidence=verified-sales">Every edition with sale prices <span>↗</span></Link></div>
            <div className="rar-concept-sale-strip">{topSales.map(saleCard)}</div>
          </div>
        </div>
      </section> : null}

      {priceCheck.length ? <section className="rar-concept-container rar-price-check-section" id="price-check">
        <div className="rar-concept-section-heading"><div><p className="rar-concept-kicker">PRICE CHECK</p><h2>Got one of these at home?</h2></div></div>
        <PriceCheck books={priceCheck} />
      </section> : null}

      <section className="rar-concept-catalogue" id="browse">
        <div className="rar-concept-container">
          <div className="rar-concept-section-heading">
            <div><p className="rar-concept-kicker">DISCOVER</p><h2>Popular manga.</h2></div>
            <Link href="/browse">Browse the full catalogue <span>↗</span></Link>
          </div>
          <div className="rar-concept-book-grid">
            {popular.map((edition) => <Link className="rar-concept-book" href={`/edition/${edition.id}`} key={edition.id}>
              <div className="rar-concept-book-image">{cover(edition)}</div>
              <strong>{editionName(edition)}</strong><span>{editionMeta(edition)}</span>
            </Link>)}
          </div>
        </div>
      </section>

      <section className="rar-concept-container rar-concept-join" id="join">
        <h2>Your collection deserves its own page.</h2>
        <p>Add your books, pick a cabinet and send friends the link.</p>
        <Link className="rar-concept-button is-primary" href="/portfolio">Start your shelf <span aria-hidden="true">↗</span></Link>
      </section>

      <section className="rar-concept-buy" id="buy">
        <div className="rar-concept-container rar-concept-buy-heading"><div><p className="rar-concept-kicker">BUY MANGA</p><h2>Copies for sale now.</h2></div><Link href="/buy-manga">View available copies ↗</Link></div>
        {listings.length ? <HomeLiveListingsRail listings={listings} /> : <p className="rar-concept-buy-empty rar-concept-container">No recently checked copies to show right now. Browse the catalogue while Scout looks for more.</p>}
      </section>
    </main>
  );
}
