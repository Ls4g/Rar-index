import type { CSSProperties } from "react";
import Link from "next/link";
import ThemeToggle from "@/components/ThemeToggle";
import EditionCover from "@/components/EditionCover";
import MarketCurrencyProvider from "@/components/MarketCurrencyProvider";
import PriceHistoryChart from "@/components/PriceHistoryChart";
import { comparisonGroup, convertSale, formatPrice, type FxRate } from "@/lib/fx";
import { englishTitle, isJapaneseEdition } from "@/lib/editionDisplay";
import type { SeriesSale } from "@/lib/priceSeries";
import { supabase } from "@/lib/supabase";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";
import { selectHomeLiveListings, type HomeListingCard, type HomeListingEdition, type HomeListingLead, type HomeListingProfile } from "@/lib/homeLiveListings";
import HomeLiveListingsRail from "@/components/HomeLiveListingsRail";
import HomeCatalogueSearch from "@/components/HomeCatalogueSearch";
import { publicListingUrl } from "@/lib/liveListings";
import "@/app/design-concept/style.css";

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

type ConceptSale = SeriesSale & {
  edition_id: string;
  source_listing_url: string;
  match_status: string;
};

const preferredSeries = [
  "One Piece", "Hunter x Hunter", "Dragon Ball", "Naruto", "Berserk", "Bleach",
  "Jujutsu Kaisen", "Chainsaw Man", "Slam Dunk", "Black Clover", "Demon Slayer",
  "Attack on Titan", "Fullmetal Alchemist", "Kagurabachi", "Frieren",
];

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

type TopSale = { sale: ConceptSale; edition: ConceptEdition; change: number | null };

// One card: the cover, what it sold for, and how that compares with the
// edition's previous sale of the same kind: raw, graded and gold foil kept
// apart, and a proven first print only against another proven first print.
// "Series Vol. N" on every card, whatever the edition's own title looks like
// ("DEATH NOTE 2", "Bleach, Vol. 1: Strawberry and the Soul Reapers", none).
function shortName(edition: ConceptEdition) {
  return edition.series && edition.volume_number ? `${edition.series} Vol. ${edition.volume_number}` : englishTitle(edition) ?? editionName(edition);
}

function saleCard({ sale, edition, change }: TopSale) {
  const name = `${shortName(edition)}${isJapaneseEdition(edition) ? " (Japanese)" : ""}`;
  const kind = comparisonGroup(sale).grading;
  return <Link className="rar-concept-sale-card" href={`/edition/${edition.id}`} key={sale.id} aria-label={`${name}, sold for ${formatPrice(sale.sale_price, sale.currency)}`} title={name}>
    <div className="rar-concept-sale-card-cover">{cover(edition)}</div>
    <strong className="rar-concept-sale-card-price">{formatPrice(sale.sale_price, sale.currency)}</strong>
    <span className="rar-concept-sale-card-name">{shortName(edition)}{isJapaneseEdition(edition) ? <i className="edition-jp-tag">JP</i> : null}</span>
    <small>{[edition.publisher, saleDay(sale.sold_date)].filter(Boolean).join(" · ")}{kind !== "Raw" ? ` · ${kind.replace(/^Graded · /, "")}` : ""}</small>
    <small className={change === null ? "" : change >= 0 ? "is-up" : "is-down"}>
      {change === null ? "–" : `${change >= 0 ? "▲" : "▼"} ${Math.abs(Math.round(change))}% on last sale`}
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

export default async function ConceptExperience({ preview = false }: { preview?: boolean }) {
  const liveListingsPromise = getHomeLiveListings();
  const [{ data: catalogueData }, { data: saleData }] = await Promise.all([
    supabase.from("manga_editions")
      .select("id,title,series,volume_number,language,publisher,cover_image_url,cover_verification_status")
      .eq("is_verified", true).eq("record_kind", "publication")
      .eq("cover_verification_status", "verified").not("cover_image_url", "is", null)
      .limit(500),
    supabase.from("price_observations")
      .select("id,edition_id,source_listing_url,sold_date,sale_price,currency,listing_title,grading_company,grade_label,grading_reviewed_at,match_status,print_classification,known_printing_number")
      .eq("sale_status", "confirmed").eq("match_status", "verified_match")
      .not("source_listing_url", "is", null).order("sold_date", { ascending: false }).limit(500),
  ]);

  const catalogue = (catalogueData ?? []) as ConceptEdition[];
  const allSales = (saleData ?? []) as ConceptSale[];
  const withCovers = catalogue.filter((row) => row.cover_image_url);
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
  const seen = new Set<string>();
  const featured = gallery.filter((edition) => {
    const key = (edition.series || edition.title || edition.id).toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  }).slice(0, 12);
  // The featured grid shows only editions with a price chart: 3+ verified
  // sales in one comparison group (raw, a grade, gold foil), as on the edition page.
  const { data: groupData } = await supabase.from("price_observations")
    .select("edition_id,sold_date,sale_price,currency,grading_company,grade_label,listing_title")
    .eq("sale_status", "confirmed").eq("match_status", "verified_match").limit(10000);
  const groupCounts = new Map<string, number>();
  for (const sale of (groupData ?? []) as Array<ConceptSale>) {
    const key = `${sale.edition_id}|${comparisonGroup(sale).key}`;
    groupCounts.set(key, (groupCounts.get(key) ?? 0) + 1);
  }
  const charted = new Set([...groupCounts].filter(([, count]) => count >= 3).map(([key]) => key.split("|")[0]));
  const chartSeen = new Set<string>();
  const featuredGrid = gallery.filter((edition) => {
    if (!charted.has(edition.id)) return false;
    const key = (edition.series || edition.title || edition.id).toLowerCase();
    if (chartSeen.has(key)) return false;
    chartSeen.add(key);
    return true;
  }).slice(0, 8);
  const saleCount = new Map<string, number>();
  for (const sale of allSales) saleCount.set(sale.edition_id, (saleCount.get(sale.edition_id) ?? 0) + 1);
  const product = [...gallery].sort((a, b) => (saleCount.get(b.id) ?? 0) - (saleCount.get(a.id) ?? 0))[0] ?? null;
  const productSales = product ? allSales.filter((sale) => sale.edition_id === product.id) : [];
  const { data: rateData } = await supabase.from("exchange_rates")
    .select("rate_date,currency,rate_per_eur,source_name,source_url")
    .order("rate_date", { ascending: true }).limit(1000);
  const rates = (rateData ?? []) as FxRate[];
  // The week's five biggest verified sales (compared in pounds), each against
  // the edition's previous sale of the same kind. Facts only, no trend claims.
  const weekStart = new Date(Date.now() - 7 * 86_400_000).toISOString().slice(0, 10);
  const inPounds = (sale: ConceptSale) => convertSale(sale, "GBP", rates)?.converted_price ?? null;
  const biggest = allSales
    .filter((sale) => sale.sold_date && sale.sold_date >= weekStart)
    .map((sale) => ({ sale, pounds: inPounds(sale) }))
    .filter((entry): entry is { sale: ConceptSale; pounds: number } => entry.pounds !== null)
    .sort((a, b) => b.pounds - a.pounds).slice(0, 5);
  const topIds = [...new Set(biggest.map((entry) => entry.sale.edition_id))];
  const [{ data: topEditionData }, { data: topHistoryData }] = topIds.length ? await Promise.all([
    supabase.from("manga_editions").select("id,title,series,volume_number,language,publisher,cover_image_url,cover_verification_status").in("id", topIds),
    supabase.from("price_observations")
      .select("id,edition_id,source_listing_url,sold_date,sale_price,currency,listing_title,grading_company,grade_label,grading_reviewed_at,match_status,print_classification,known_printing_number")
      .eq("sale_status", "confirmed").eq("match_status", "verified_match").in("edition_id", topIds)
      .order("sold_date", { ascending: false }).limit(1000),
  ]) : [{ data: [] }, { data: [] }];
  const topEditions = new Map(((topEditionData ?? []) as ConceptEdition[]).map((edition) => [edition.id, edition]));
  const topHistory = (topHistoryData ?? []) as unknown as ConceptSale[];
  const topSales: TopSale[] = biggest.flatMap(({ sale, pounds }) => {
    const edition = topEditions.get(sale.edition_id);
    if (!edition) return [];
    const group = comparisonGroup(sale).key;
    const previous = topHistory.find((other) => other.edition_id === sale.edition_id && other.id !== sale.id
      && other.sold_date && sale.sold_date && other.sold_date < sale.sold_date && comparisonGroup(other).key === group
      && other.print_classification === sale.print_classification);
    const before = previous ? inPounds(previous) : null;
    return [{ sale, edition, change: before ? ((pounds - before) / before) * 100 : null }];
  });
  const { data: spotlightSelection } = preview ? { data: null } : await getSupabaseAdmin()
    .from("homepage_feature_selections").select("edition_id")
    .eq("slot", "edition_of_week").order("selected_at", { ascending: false }).limit(1).maybeSingle();
  const heroEdition = gallery.find((edition) => edition.id === spotlightSelection?.edition_id)
    ?? featured.find((edition) => edition.series?.toLowerCase() === "one piece") ?? featured[0] ?? null;
  const heroSketch = heroEdition?.series?.toLowerCase() === "dragon ball"
    ? "/rar-dragon-ball-hero-sketch-clean.png"
    : heroEdition?.series?.toLowerCase() === "one piece"
      ? "/rar-one-piece-cover-sketch-v2.png" : null;
  // The homepage preview is a small version of the real gallery Wall: a lit
  // display cabinet with one series run stacked in a double cube and a single
  // book either side. Covers are real RAR catalogue covers; the collector is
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
  const showcaseSingles = featured.filter((edition) => edition.series?.toLowerCase() !== showcaseRun?.series.toLowerCase()).slice(0, showcaseRun ? 2 : 3);
  const showcaseCount = showcaseSingles.length + (showcaseRun ? showcaseRun.slots.filter((slot) => slot.edition).length : 0);
  const liveListings = await liveListingsPromise;

  return (
    <MarketCurrencyProvider initialCurrency="GBP">
      <main className="rar-concept">
        {preview ? <div className="rar-concept-previewbar">
          <span>RAR design concept · built as a real responsive page</span>
          <Link href="/">Current RAR ↗</Link>
        </div> : null}
        <header className="rar-concept-header">
          <Link className="rar-concept-logo" href={preview ? "#home" : "/"} aria-label="RAR home"><b>R</b><span>RAR</span><small>INDEX</small></Link>
          <nav aria-label="Main navigation">
            <Link href={preview ? "#browse" : "/browse"}>Discover</Link><Link href={preview ? "#edition" : "/browse?evidence=verified-sales"}>With sale prices</Link><Link href={preview ? "#showcase" : "/collection"}>Collections</Link>{preview ? null : <Link href="/collectors">Collectors</Link>}<Link href={preview ? "#buy" : "/buy-manga"}>Buy manga</Link>{preview ? null : <><Link className="rar-public-header-secondary" href="/request-edition">Request a manga</Link><Link className="rar-public-header-secondary" href="/staff-login">Staff</Link></>}<ThemeToggle />
          </nav>
          <Link className="rar-concept-header-cta" href={preview ? "#join" : "/portfolio"}>Your shelf <span>↗</span></Link>
        </header>

        <section className="rar-concept-hero rar-concept-container" id="home">
          <div className="rar-concept-hero-copy">
            <p className="rar-concept-kicker">THE HOME FOR MANGA COLLECTORS</p>
            <h1>Your manga, all in one place.<br /><em>Real prices when you need them.</em></h1>
            <p>Add the exact editions you own, first prints and Japanese originals included, and keep your whole collection on one shelf. Every price on RAR is a real sale, checked by hand.</p>
            <HomeCatalogueSearch />
            <div className="rar-concept-actions">
              <Link className="rar-concept-button is-primary" href={preview ? "#join" : "/portfolio"}>Start your shelf <span>↗</span></Link>
            </div>
          </div>
          {heroEdition ? <div className="rar-concept-hero-feature" aria-label="Featured manga edition">
            <div className="rar-concept-hero-feature-ink" aria-hidden="true" style={{ backgroundImage: heroSketch ? `url(${heroSketch})` : "none" }} />
            <div className="rar-concept-hero-feature-top"><span>FEATURED EDITION</span><span>RAR / 01</span></div>
            <Link className="rar-concept-hero-feature-book" href={`/edition/${heroEdition.id}`} aria-label={`Explore ${editionName(heroEdition)}, volume ${heroEdition.volume_number}`}>
              {cover(heroEdition)}
            </Link>
            <div className="rar-concept-hero-feature-bottom">
              <div><small>FROM THE RAR CATALOGUE</small><strong>{editionName(heroEdition)}</strong><span>{editionMeta(heroEdition)}</span></div>
              <Link href={`/edition/${heroEdition.id}`}>Explore edition ↗</Link>
            </div>
          </div> : null}
        </section>

        {/* The shelf is the main feature, so it comes straight after the hero. */}
        <section className="rar-concept-showcase" id="showcase"><div className="rar-concept-container rar-concept-showcase-hero" id="join">
          <div className="rar-concept-showcase-copy">
            <p className="rar-concept-kicker">A SHELF TO SHARE</p>
            <h2>Share your<br />collection<span>.</span></h2>
            <p>Pick the books you want to show and arrange them in a gallery with your own title, notes and theme. Share it at your own RAR link: visitors can open any book to see the exact edition, and leave a like or a comment.</p>
            <div className="rar-concept-showcase-actions">
              <Link className="rar-concept-button is-primary" href="/portfolio">Build your shelf <span aria-hidden="true">↗</span></Link>
              <Link className="rar-concept-showcase-demo-link" href="/demo#gallery">View portfolio demo <span aria-hidden="true">↗</span></Link>
            </div>
            <small>Fictional gallery preview · real RAR catalogue covers</small>
          </div>
          <Link className="rar-concept-join-preview" href="/demo#gallery" aria-label="Explore a fictional collector gallery example">
            <div className="rar-concept-join-preview-heading">
              <span className="rar-concept-join-avatar" aria-hidden="true">O</span>
              <div><span>FICTIONAL COLLECTOR GALLERY</span><h3>The Opening Chapter</h3><p>A few favourites, on display.</p></div>
              <span className="rar-concept-join-preview-link" aria-hidden="true">Explore gallery ↗</span>
            </div>
            <div className="rar-concept-join-cabinet">
              {[showcaseSingles[0] ? { kind: "single" as const, edition: showcaseSingles[0] } : null,
                showcaseRun ? { kind: "run" as const } : null,
                ...showcaseSingles.slice(1).map((edition) => ({ kind: "single" as const, edition }))]
                .filter((piece): piece is NonNullable<typeof piece> => piece !== null)
                .map((piece) => piece.kind === "run" && showcaseRun ? <div className="rar-concept-join-cube is-run" key="run">
                  <span className="rar-concept-join-cube-light" aria-hidden="true" />
                  <div className="rar-concept-join-cube-bay">
                    <div className="rar-concept-join-stack" style={{ "--n1": Math.max(showcaseRun.slots.length - 1, 1) } as CSSProperties}>
                      {showcaseRun.slots.map((slot, slotIndex) => <div className={`rar-concept-join-stack-card${slot.edition ? "" : " is-gap"}`} key={slot.volume} style={{ "--k": slotIndex, zIndex: showcaseRun.slots.length - slotIndex } as CSSProperties}>
                        {slot.edition ? cover(slot.edition) : null}
                        <span aria-hidden="true">{slot.volume}</span>
                      </div>)}
                    </div>
                  </div>
                  <span className="rar-concept-join-cube-lip" aria-hidden="true" />
                  <p><b>SERIES RUN</b>{showcaseRun.series}<small>{showcaseRun.slots.filter((slot) => slot.edition).length} of {showcaseRun.slots.length} · 1 still to find</small></p>
                </div> : piece.kind === "single" ? <div className="rar-concept-join-cube" key={piece.edition.id}>
                  <span className="rar-concept-join-cube-light" aria-hidden="true" />
                  <div className="rar-concept-join-cube-bay"><div className="rar-concept-join-single">{cover(piece.edition)}</div></div>
                  <span className="rar-concept-join-cube-lip" aria-hidden="true" />
                  <p><b>{piece.edition.publisher ?? "Edition"}</b>{piece.edition.series ?? piece.edition.title}{piece.edition.volume_number ? <small>Vol. {piece.edition.volume_number}</small> : null}</p>
                </div> : null)}
            </div>
            <div className="rar-concept-join-preview-foot"><span>{showcaseCount} editions in one cabinet</span><span>Real RAR covers · demo display</span></div>
          </Link>
        </div></section>

        {topSales.length ? <section className="rar-concept-sales" id="sales">
          <div className="rar-concept-container">
            <div className="rar-concept-sales-card">
              <div className="rar-concept-section-heading"><div><p className="rar-concept-kicker">VERIFIED SALES</p><h2>Biggest sales this week.</h2></div><Link href="/browse?evidence=verified-sales">Every edition with sale prices <span>↗</span></Link></div>
              <div className="rar-concept-sale-strip">{topSales.map(saleCard)}</div>
            </div>
          </div>
        </section> : null}

        <section className="rar-concept-catalogue" id="browse">
          <div className="rar-concept-container">
            <div className="rar-concept-section-heading">
              <div><p className="rar-concept-kicker">DISCOVER</p><h2>Find the edition that matters to you.</h2></div>
              <Link href="/browse">Browse the full catalogue <span>↗</span></Link>
            </div>
            <div className="rar-concept-browse-layout">
              <aside aria-label="Catalogue categories"><p>EXPLORE</p><a href="#browse" aria-current="page">Featured manga</a><a href="#showcase">Collector shelves</a><a href="#edition">Sales history</a><a href="#buy">Available copies</a><span>{preview ? `${featuredGrid.length} covers in this preview` : "Every one has a price chart"}</span></aside>
              <div className="rar-concept-book-grid">
                {featuredGrid.map((edition) => <Link className="rar-concept-book" href={`/edition/${edition.id}`} key={edition.id}>
                  <div className="rar-concept-book-image">{cover(edition)}</div>
                  <strong>{editionName(edition)}</strong><span>{editionMeta(edition)}</span>
                </Link>)}
              </div>
            </div>
          </div>
        </section>

        {product ? <section className="rar-concept-edition rar-concept-container" id="edition">
          <div className="rar-concept-section-heading"><div><p className="rar-concept-kicker">EDITION PAGE</p><h2>The book first. The evidence close behind.</h2></div><Link href={`/edition/${product.id}`}>Open current edition <span>↗</span></Link></div>
          <div className="rar-concept-product-top">
            <div className="rar-concept-product-image">{cover(product)}</div>
            <div className="rar-concept-product-copy">
              <p className="rar-concept-kicker">{product.language?.toUpperCase()} · {product.publisher?.toUpperCase()}</p>
              <h3>{editionName(product)}</h3><p className="rar-concept-product-volume">Volume {product.volume_number || "—"}</p>
              <div className="rar-concept-product-facts"><div><span>EDITION</span><strong>{product.language} publication</strong></div><div><span>VERIFIED SALES</span><strong>{productSales.length} source linked</strong></div></div>
              <Link className="rar-concept-button is-primary" href={`/portfolio?edition=${product.id}`}>Add to your shelf <span>↗</span></Link>
              <Link className="rar-concept-product-link" href={`/edition/${product.id}`}>See full edition details and live copies →</Link>
            </div>
          </div>
          <div className="rar-concept-market">
            <div className="rar-concept-market-heading"><div><p className="rar-concept-kicker">THE MARKET</p><h3>What copies actually sold for</h3></div><span>{productSales.length} verified sales</span></div>
            <PriceHistoryChart rates={rates} sales={productSales} />
            {productSales.length ? <details className="rar-concept-sale-list"><summary>RECENT ORIGINAL SOURCES <small>{Math.min(3, productSales.length)} {productSales.length === 1 ? "sale" : "sales"}</small></summary>{productSales.slice(0, 3).map((sale, index) => <a href={publicListingUrl(sale.source_listing_url)} key={`${sale.source_listing_url}-${index}`} rel="noopener noreferrer" target="_blank">{new Intl.NumberFormat("en-GB", { style: "currency", currency: sale.currency }).format(sale.sale_price)} <small>{sale.sold_date}</small><b>View source ↗</b></a>)}</details> : null}
          </div>
        </section> : null}

        <section className="rar-concept-buy" id="buy">
          <div className="rar-concept-container rar-concept-buy-heading"><div><p className="rar-concept-kicker">BUY MANGA</p><h2>See the edition. Then find a copy.</h2><p>Browse copies listed for sale, with their asking prices clearly separate from completed sales.</p></div><Link href={preview ? (product ? `/edition/${product.id}` : "/browse") : "/buy-manga"}>View available copies ↗</Link></div>
          {liveListings.length ? <HomeLiveListingsRail listings={liveListings} /> : <p className="rar-concept-buy-empty rar-concept-container">No recently checked copies to show right now. Browse the catalogue while Scout looks for more.</p>}
        </section>
      </main>
    </MarketCurrencyProvider>
  );
}
