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
import type { GalleryTheme } from "@/lib/collectorGalleryTheme";
import { loadShelf, type ShelfEdition } from "./loadShelf";
import DemoBookShelf, { type DemoBookEdition, type DemoSeriesBook } from "@/app/design-concept/collector/DemoBookShelf";
import "@/app/design-concept/style.css";
import "@/app/design-concept/collector/style.css";
import "@/app/design-concept/collector/physical-book.css";
import "@/app/design-concept/collector/gallery.css";
import "@/app/design-concept/collector/in-hand.css";
import "@/app/collectors/social.css";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ username: string }> }): Promise<Metadata> {
  const { username } = await params;
  const shelf = await loadShelf(username);
  if (!shelf) return { title: "Collector shelf — RAR Index", robots: { index: false } };
  return {
    title: `${shelf.displayName}'s shelf — RAR Index`,
    description: `${shelf.editions.length} manga on ${shelf.displayName}'s public shelf, catalogued by exact edition on RAR Index.`,
    alternates: { canonical: `/collectors/${encodeURIComponent(shelf.displayName)}` },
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
