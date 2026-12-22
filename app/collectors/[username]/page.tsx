import Link from "next/link";
import type { Metadata } from "next";
import EditionCover from "@/components/EditionCover";
import PublicHeader from "@/components/PublicHeader";
import ThemeToggle from "@/components/ThemeToggle";
import CollectorShareButton from "@/components/CollectorShareButton";
import CollectorGalleryLike from "@/components/CollectorGalleryLike";
import CollectorAvatar from "@/components/CollectorAvatar";
import CollectorGalleryComments from "@/components/CollectorGalleryComments";
import { supabase } from "@/lib/supabase";
import { collectorAvatarUrl } from "@/lib/collectorAvatar";
import { collectorMarketGuide, type CollectorMarketSale } from "@/lib/collectorMarketGuide";
import { normalizeUsername } from "@/lib/username";
import { volumeSortValue } from "@/lib/seriesCompletion";
import { publisherFamilyKey } from "@/lib/liveListings";
import { allowedGalleryTheme, collectionNumberLabel, type GalleryTheme } from "@/lib/collectorGalleryTheme";
import DemoBookShelf, { type DemoBookEdition, type DemoSeriesBook, type DemoWallRun } from "@/app/design-concept/collector/DemoBookShelf";
import "@/app/design-concept/style.css";
import "@/app/design-concept/collector/style.css";
import "@/app/design-concept/collector/physical-book.css";
import "@/app/design-concept/collector/gallery.css";
import "@/app/design-concept/collector/in-hand.css";
import "@/app/collectors/social.css";

export const dynamic = "force-dynamic";

type ShelfEdition = {
  id: string;
  title: string | null;
  series: string | null;
  volume_number: string | null;
  language: string | null;
  publisher: string | null;
  edition_statement: string | null;
  printing_number: number | null;
  variant_name: string | null;
  cover_image_url: string | null;
  cover_verification_status: string | null;
};

// A published shelf carries no money at all. public_shelf_editions exposes a
// handle and an edition id and nothing else -- no purchase price, date, note
// or quantity ever reaches this page, because those columns are not in the
// view. Anyone arriving here sees what someone owns, never what they paid.
async function loadShelf(username: string) {
  const key = normalizeUsername(username);
  const { data: rows } = await supabase
    .from("public_shelf_editions")
    .select("username,edition_id")
    .eq("username_key", key);

  const shelf = (rows ?? []) as Array<{ username: string; edition_id: string }>;
  if (!shelf.length) return null;

  const { data: profile } = await supabase.from("collector_profiles")
    .select("user_id,comments_enabled,avatar_updated_at,bio,collection_number").eq("username_key", key).eq("shelf_is_public", true).maybeSingle();
  const { data: layout } = profile?.user_id ? await supabase.from("collector_gallery_layouts")
    .select("edition_ids,title,caption,edition_comments,gallery_theme,show_premium_badge,show_missing_volumes").eq("user_id", profile.user_id).maybeSingle() : { data: null };
  const { data: premiumAccess } = profile?.user_id ? await supabase.from("collector_premium_access")
    .select("user_id").eq("user_id", profile.user_id).maybeSingle() : { data: null };
  const hasPremiumPreview = Boolean(premiumAccess?.user_id);
  const { data: unlocks } = profile?.user_id ? await supabase.from("collector_cabinet_unlocks")
    .select("theme").eq("user_id", profile.user_id) : { data: null };

  const editionIds = [...new Set(shelf.map((row) => row.edition_id))];
  const { data: editionData } = await supabase
    .from("manga_editions")
    .select("id,title,series,volume_number,language,publisher,edition_statement,printing_number,variant_name,cover_image_url,cover_verification_status")
    .in("id", editionIds);

  const editions = (editionData ?? []) as ShelfEdition[];
  const seriesNames = [...new Set(editions.map((edition) => edition.series).filter((value): value is string => Boolean(value)))];
  const catalogueData: Array<{ series: string | null; language: string | null; volume_number: string | null; publisher: string | null; edition_statement: string | null }> = [];
  for (let offset = 0; seriesNames.length; offset += 1000) {
    const { data, error } = await supabase.from("manga_editions")
      .select("series,language,volume_number,publisher,edition_statement").eq("is_verified", true).eq("record_kind", "publication")
      .in("series", seriesNames).order("id").range(offset, offset + 999);
    if (error) break;
    catalogueData.push(...(data ?? []));
    if (!data || data.length < 1000) break;
  }
  const { data: printRunsData } = editionIds.length ? await supabase.from("manga_editions")
    .select("id,printing_of_edition_id").in("printing_of_edition_id", editionIds) : { data: [] };
  const printRuns = (printRunsData ?? []) as Array<{ id: string; printing_of_edition_id: string }>;
  const familyIds = [...editionIds, ...printRuns.map((run) => run.id)];
  const sales: Array<CollectorMarketSale & { edition_id: string }> = [];
  for (let offset = 0; familyIds.length; offset += 1000) {
    const { data, error } = await supabase.from("price_observations")
      .select("edition_id,sale_status,match_status,source_listing_url,sold_date,sale_price,currency,grading_company,grade_label,grading_reviewed_at,listing_title,print_classification,printing_proof_url,known_printing_number")
      .in("edition_id", familyIds).eq("sale_status", "confirmed").eq("match_status", "verified_match")
      .not("source_listing_url", "is", null).order("sold_date").range(offset, offset + 999);
    if (error) break;
    sales.push(...(data ?? []) as Array<CollectorMarketSale & { edition_id: string }>);
    if (!data || data.length < 1000) break;
  }
  const childIds = new Map<string, string[]>();
  for (const run of printRuns) childIds.set(run.printing_of_edition_id, [...(childIds.get(run.printing_of_edition_id) ?? []), run.id]);
  const ownedBySeries = new Map<string, ShelfEdition[]>();
  for (const edition of editions) {
    const key = `${edition.series || edition.title || edition.id}::${edition.language || ""}`;
    ownedBySeries.set(key, [...(ownedBySeries.get(key) ?? []), edition]);
  }
  const books: DemoSeriesBook[] = [...ownedBySeries].map(([key, owned]) => {
    const sorted = [...owned].sort((a, b) => (volumeSortValue(a.volume_number) ?? 9999) - (volumeSortValue(b.volume_number) ?? 9999) || a.id.localeCompare(b.id));
    const representative = sorted.find((edition) => edition.cover_verification_status === "verified" && edition.cover_image_url) ?? sorted[0];
    const toBookEdition = (edition: ShelfEdition): DemoBookEdition => {
      const ids = new Set([edition.id, ...(childIds.get(edition.id) ?? [])]);
      return {
        id: edition.id, title: edition.title, series: edition.series, volumeNumber: edition.volume_number,
        language: edition.language, publisher: edition.publisher, coverUrl: edition.cover_image_url,
        coverStatus: edition.cover_verification_status,
        marketGuide: collectorMarketGuide(sales.filter((sale) => ids.has(sale.edition_id))),
      };
    };
    const catalogued = new Set(catalogueData.filter((row) => row.series === representative.series && row.language === representative.language)
      .map((row) => row.volume_number?.trim()).filter(Boolean));
    const ownedVolumes = new Set(sorted.map((edition) => edition.volume_number?.trim() || edition.id));
    return {
      key, name: representative.series || representative.title || "Manga series", language: representative.language,
      representative: toBookEdition(representative), owned: sorted.map(toBookEdition),
      ownedVolumeCount: ownedVolumes.size,
      cataloguedVolumes: Math.max(ownedVolumes.size, catalogued.size),
    };
  }).sort((a, b) => b.owned.length - a.owned.length || a.name.localeCompare(b.name));

  const galleryEligible = new Map(books.flatMap((book) => book.owned)
    .filter((edition) => edition.coverStatus === "verified" && edition.coverUrl)
    .map((edition) => [edition.id, edition]));
  const initialIds = [...galleryEligible.values()].sort((a, b) => (a.series ?? "").localeCompare(b.series ?? "") ||
    (volumeSortValue(a.volumeNumber) ?? 9999) - (volumeSortValue(b.volumeNumber) ?? 9999) || a.id.localeCompare(b.id)).map((edition) => edition.id);
  const chosenIds: string[] = layout?.edition_ids ?? initialIds.slice(0, 16);
  const pickedEditions = chosenIds.flatMap((id) => galleryEligible.has(id) ? [galleryEligible.get(id)!] : []).slice(0, 16);

  // Series runs on the Wall. Volumes only count as one run when they are the
  // same exact edition (series, language, publisher family and edition
  // statement), so a VIZ single and a 3-in-1 omnibus never share a bay.
  const editionById = new Map(editions.map((edition) => [edition.id, edition]));
  const runKey = (row: { series: string | null; language: string | null; publisher: string | null; edition_statement: string | null }) =>
    row.series ? [row.series.trim().toLowerCase(), (row.language ?? "").toLowerCase(), publisherFamilyKey(row.publisher) ?? "", (row.edition_statement ?? "").trim().toLowerCase()].join("::") : null;
  const wallByRun = new Map<string, DemoBookEdition[]>();
  for (const item of pickedEditions) {
    const key = editionById.has(item.id) ? runKey(editionById.get(item.id)!) : null;
    if (key) wallByRun.set(key, [...(wallByRun.get(key) ?? []), item]);
  }
  const showMissing = layout?.show_missing_volumes ?? true;
  const runs = new Map<string, DemoWallRun>();
  for (const [key, members] of wallByRun) {
    if (members.length < 2) continue;
    // Every volume of this edition on the public shelf counts as owned, even
    // one the collector has not put on the wall: it must never show as a gap.
    const memberIds = new Set(members.map((item) => item.id));
    const shelfVolumes = editions.filter((edition) => runKey(edition) === key);
    const ownedVolumes = shelfVolumes.map((edition) => edition.volume_number?.trim()).filter((value): value is string => Boolean(value));
    const extras = shelfVolumes.filter((edition) => !memberIds.has(edition.id) && edition.volume_number?.trim()).map((edition) => ({
      volume: edition.volume_number!.trim(),
      coverUrl: edition.cover_verification_status === "verified" ? edition.cover_image_url : null,
      title: edition.title,
    }));
    const catalogued = new Set(catalogueData.filter((row) => runKey(row) === key).map((row) => row.volume_number?.trim()).filter((value): value is string => Boolean(value)));
    for (const volume of ownedVolumes) catalogued.add(volume);
    const byVolume = (a: string, b: string) => (volumeSortValue(a) ?? 9999) - (volumeSortValue(b) ?? 9999) || a.localeCompare(b);
    // A very long series would turn one stack into a blur of outlines, so past
    // 30 catalogued volumes the stack shows only what the collector owns.
    const slots = showMissing && catalogued.size <= 30 ? [...catalogued].sort(byVolume) : [...new Set(ownedVolumes)].sort(byVolume);
    const first = editionById.get(members[0].id)!;
    runs.set(key, {
      key, name: first.series ?? members[0].series ?? "Series",
      editionLine: [first.publisher, first.edition_statement, first.language].filter(Boolean).join(" · "),
      slots, catalogued: catalogued.size, owned: new Set(ownedVolumes).size, extras,
    });
  }
  const wallEditions = pickedEditions.map((item) => {
    const key = editionById.has(item.id) ? runKey(editionById.get(item.id)!) : null;
    const run = key ? runs.get(key) : undefined;
    return run ? { ...item, run } : item;
  });

  const galleryComments = Object.fromEntries(Object.entries(layout?.edition_comments ?? {})
    .filter(([id, body]) => wallEditions.some((edition) => edition.id === id) && typeof body === "string")) as Record<string, string>;
  return { displayName: shelf[0].username, collectionNumber: collectionNumberLabel(profile?.collection_number), profileUserId: profile?.user_id ?? "", avatarUrl: profile?.user_id ? collectorAvatarUrl(profile.user_id, profile.avatar_updated_at) : null, bio: profile?.bio?.trim() || null, commentsEnabled: profile?.comments_enabled ?? false, editions, books, wallEditions, galleryTitle: layout?.title ?? "", galleryCaption: layout?.caption ?? "", galleryComments,
    galleryTheme: allowedGalleryTheme(layout?.gallery_theme, hasPremiumPreview, (unlocks ?? []).map((row) => row.theme as string)),
    showPremiumBadge: hasPremiumPreview && Boolean(layout?.show_premium_badge) };
}

export async function generateMetadata({ params }: { params: Promise<{ username: string }> }): Promise<Metadata> {
  const { username } = await params;
  const shelf = await loadShelf(username);
  if (!shelf) return { title: "Collector shelf — RAR Index" };
  return {
    title: `${shelf.displayName}'s shelf — RAR Index`,
    description: `${shelf.editions.length} manga on ${shelf.displayName}'s public shelf, catalogued by exact edition on RAR Index.`,
  };
}

export default async function CollectorShelfPage({ params }: { params: Promise<{ username: string }> }) {
  const { username } = await params;
  const shelf = await loadShelf(username);
  const { data: socialCounts, error: socialError } = shelf?.profileUserId
    ? await supabase.rpc("collector_gallery_social_counts", { profile_ids: [shelf.profileUserId] })
    : { data: [], error: null };
  const social = socialCounts?.[0] as { like_count: number; comment_count: number } | undefined;

  return !shelf ? (
    <main className="public-page collector-shelf-page"><PublicHeader />
      <section className="tool-hero">
        <p className="eyebrow">Collector shelf</p>
        <h1>No public shelf here.</h1>
        <p>Either nobody has claimed <strong>@{username}</strong>, or they have not made their shelf public. Shelves are private until a collector chooses to publish one.</p>
      </section>
    </main>
  ) : (
    <main className="rar-concept rar-demo-profile rar-public-collector" data-gallery-theme={shelf.galleryTheme}>
      <header className="rar-concept-header">
        <Link className="rar-concept-logo" href="/" aria-label="RAR Index home"><b>R</b><span>RAR</span><small>INDEX</small></Link>
        <nav aria-label="Main navigation"><Link href="/browse">Discover</Link><Link href="/browse?evidence=verified-sales">With sale prices</Link><Link href="/collection">Collections</Link><Link href="/collectors">Collectors</Link><Link href="/buy-manga">Buy manga</Link><Link className="rar-public-header-secondary" href="/request-edition">Request a manga</Link><Link className="rar-public-header-secondary" href="/staff-login">Staff</Link><ThemeToggle /></nav>
        <Link className="rar-concept-header-cta" href="/portfolio">Your shelf <span>↗</span></Link>
      </header>
      <ShelfBody displayName={shelf.displayName} collectionNumber={shelf.collectionNumber} profileUserId={shelf.profileUserId} avatarUrl={shelf.avatarUrl} bio={shelf.bio} commentsEnabled={shelf.commentsEnabled} likeCount={socialError ? null : Number(social?.like_count ?? 0)} commentCount={socialError ? null : Number(social?.comment_count ?? 0)} editions={shelf.editions} books={shelf.books} wallEditions={shelf.wallEditions} galleryTitle={shelf.galleryTitle} galleryCaption={shelf.galleryCaption} galleryComments={shelf.galleryComments} galleryTheme={shelf.galleryTheme} showPremiumBadge={shelf.showPremiumBadge} />
    </main>
  );
}

function ShelfBody({ displayName, collectionNumber, profileUserId, avatarUrl, bio, commentsEnabled, likeCount, commentCount, editions, books, wallEditions, galleryTitle, galleryCaption, galleryComments, galleryTheme, showPremiumBadge }: { displayName: string; collectionNumber: string | null; profileUserId: string; avatarUrl: string | null; bio: string | null; commentsEnabled: boolean; likeCount: number | null; commentCount: number | null; editions: ShelfEdition[]; books: DemoSeriesBook[]; wallEditions: DemoBookEdition[]; galleryTitle: string; galleryCaption: string; galleryComments: Record<string, string>; galleryTheme: GalleryTheme; showPremiumBadge: boolean }) {
  const withCovers = editions.filter((edition) => edition.cover_verification_status === "verified" && edition.cover_image_url).length;
  const languages = new Set(editions.map((edition) => edition.language).filter(Boolean));
  const spotlight = books.slice(0, 3);

  return (
    <>
      <section className="rar-demo-hero" aria-labelledby="collector-title">
        <div className="rar-concept-container rar-demo-hero-inner">
          <div className="rar-demo-identity">
            <div className="rar-demo-identity-top"><CollectorAvatar name={displayName} url={avatarUrl} className="rar-demo-avatar" /><span className="rar-demo-identity-type">{collectionNumber ? `COLLECTION ${collectionNumber.toUpperCase()}` : "PUBLIC COLLECTOR SHELF"}</span></div>
            <p className="rar-demo-handle">@{displayName}{showPremiumBadge ? <span className="collector-premium-badge" title="Gallery access only; not a verification mark">Premium</span> : null}</p>
            <h1 id="collector-title">{displayName}<span>.</span></h1>
            <p className="rar-demo-bio">{bio ?? "A manga shelf made to be explored. Open a cover to see the volumes this collector chose to share."}</p>
            <CollectorShareButton username={displayName} />
            {profileUserId && likeCount !== null ? <div className="collector-gallery-social"><CollectorGalleryLike profileUserId={profileUserId} initialCount={likeCount} />{commentCount !== null && commentsEnabled ? <a href="#gallery-comments">{commentCount} {commentCount === 1 ? "comment" : "comments"} ↓</a> : null}</div> : null}
            <div className="rar-demo-stats" aria-label="Public shelf summary">
              <div><strong>{editions.length}</strong><span>SHARED EDITIONS</span></div>
              <div><strong>{books.length}</strong><span>SERIES</span></div>
              <div><strong>{languages.size}</strong><span>LANGUAGES</span></div>
            </div>
            <p className="rar-demo-disclaimer">Only publicly shared editions appear here. Purchase prices, dates and private notes are never shown.</p>
          </div>
          <div className="rar-demo-hero-gallery" aria-hidden="true">
            {spotlight.map((book, index) => <div className={`rar-demo-hero-book is-${index + 1}`} key={book.key}><EditionCover title={book.representative.title} series={book.name} volumeNumber={book.representative.volumeNumber} language={book.language} imageUrl={book.representative.coverUrl} imageStatus={book.representative.coverStatus} priority /></div>)}
            <span className="rar-demo-hero-gallery-label">RAR / COLLECTOR SHELVES</span>
          </div>
        </div>
      </section>
      <DemoBookShelf books={books} wallEditions={wallEditions} isDemo={false} ownerName={displayName} galleryTitle={galleryTitle} galleryCaption={galleryCaption} galleryComments={galleryComments} galleryTheme={galleryTheme} />
      {profileUserId ? <CollectorGalleryComments profileUserId={profileUserId} enabled={commentsEnabled} /> : null}
      <section className="rar-demo-join"><div className="rar-concept-container"><div><p className="rar-concept-kicker">BUILD YOUR OWN SHELF</p><h2>Your manga. Your shelf.</h2><p>{withCovers < editions.length ? `${editions.length - withCovers} shared editions are still waiting on a confirmed cover. ` : ""}Choose what to share; what you paid and your private notes stay yours.</p></div><Link className="rar-concept-button is-primary" href="/portfolio">Build your shelf <span>↗</span></Link></div></section>
    </>
  );
}
