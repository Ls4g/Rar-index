"use client";

import Link from "next/link";
import type { CSSProperties } from "react";
import DisplayPrice from "@/components/DisplayPrice";
import EditionCover from "@/components/EditionCover";
import type { AmountsByCurrency } from "@/lib/fx";
import type { HomeListingCard } from "@/lib/homeLiveListings";
import { publicListingUrl } from "@/lib/liveListings";

export type PricedListing = HomeListingCard & { amounts: AmountsByCurrency };

function ListingCard({ listing, copy }: { listing: PricedListing; copy: boolean }) {
  // The second pass of the loop is decoration: hidden from screen readers and
  // skipped by the keyboard, so every listing is announced and tabbed to once.
  const tab = copy ? -1 : undefined;
  return <article className="rar-concept-live-card" aria-hidden={copy || undefined}>
    <Link aria-label={`View RAR edition for ${listing.series || listing.editionTitle || "manga"}`} className="rar-concept-live-cover" href={`/edition/${listing.editionId}`} tabIndex={tab}><EditionCover imageStatus="verified" imageUrl={listing.coverImageUrl} language={listing.language} series={listing.series} title={listing.editionTitle} volumeNumber={listing.volumeNumber} /></Link>
    <p>{[listing.series || listing.editionTitle, listing.volumeNumber ? `Vol. ${listing.volumeNumber}` : null, listing.language].filter(Boolean).join(" · ")}</p>
    <h3><a data-rar-listing-click href={publicListingUrl(listing.listingUrl)} rel="noopener noreferrer" target="_blank" tabIndex={tab}>{listing.listingTitle}</a></h3>
    <div className="rar-concept-live-card-bottom"><strong><DisplayPrice amounts={listing.amounts} approximate currency={listing.currency} value={listing.askingPrice} /> <small>asking</small></strong><a data-rar-listing-click href={publicListingUrl(listing.listingUrl)} rel="noopener noreferrer" target="_blank" tabIndex={tab}>Check listing ↗</a></div>
  </article>;
}

// A continuous loop: the list is drawn twice and the track slides by exactly
// one copy, so the join is seamless. Hover or keyboard focus pauses it; with
// reduced motion it is a plain scrollable row (see style.css).
export default function HomeLiveListingsRail({ listings }: { listings: PricedListing[] }) {
  const loop = listings.length >= 4;
  const style = { "--rc-loop-seconds": `${Math.max(30, listings.length * 4)}s` } as CSSProperties;
  return <div className="rar-concept-live-market">
    <div className="rar-concept-container rar-concept-live-heading"><div><p>RECENTLY SEEN ON EBAY</p><span>{listings.length} copies to explore</span></div></div>
    <div aria-label="Recently seen manga listings" className={`rar-concept-live-rail${loop ? " is-looping" : ""}`} role="region">
      <div className="rar-concept-live-track" style={style}>
        {listings.map((listing) => <ListingCard copy={false} key={listing.id} listing={listing} />)}
        {loop ? listings.map((listing) => <ListingCard copy key={`${listing.id}-loop`} listing={listing} />) : null}
      </div>
    </div>
    <p className="rar-concept-container rar-concept-live-note">Seller asking prices, not completed sales. Edition covers are from RAR’s catalogue; check the seller’s photos and availability before buying.</p>
  </div>;
}
