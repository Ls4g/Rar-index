import type { Metadata } from "next";
import Link from "next/link";
import PublicHeader from "@/components/PublicHeader";
import { SITE_OPERATOR } from "@/lib/siteOperator";

export const metadata: Metadata = { title: "About — RAR Index", description: "What makes RAR Index different: every manga edition kept exactly, a shelf worth sharing, and prices from sales a person has checked." };

// Simple line icons drawn here, so they follow the theme colour.
const icons = {
  editions: <svg aria-hidden="true" viewBox="0 0 48 48"><rect x="7" y="9" width="10" height="30" rx="1.5" /><rect x="19" y="9" width="10" height="30" rx="1.5" /><rect x="31" y="11" width="10" height="28" rx="1.5" transform="rotate(8 36 25)" /><path d="M10 15h4M22 15h4M10 33h4M22 33h4" /></svg>,
  shelf: <svg aria-hidden="true" viewBox="0 0 48 48"><path d="M5 24h38M5 41h38" /><rect x="9" y="9" width="6" height="15" rx="1" /><rect x="17" y="12" width="6" height="12" rx="1" /><path d="M36 11.5c-1.4-2.6-5.5-2-5.5 1.1 0 2.4 3 4.4 5.5 6.4 2.5-2 5.5-4 5.5-6.4 0-3.1-4.1-3.7-5.5-1.1z" /><rect x="9" y="29" width="6" height="12" rx="1" /><rect x="17" y="27" width="6" height="14" rx="1" /><rect x="25" y="31" width="6" height="10" rx="1" /></svg>,
  checked: <svg aria-hidden="true" viewBox="0 0 48 48"><circle cx="24" cy="16" r="7" /><path d="M11 40c1.5-8 6.5-12 13-12s11.5 4 13 12" /><path d="M30 33l4 4 8-9" /></svg>,
};

export default function AboutPage() {
  return <main className="public-page">
    <PublicHeader />
    <section className="tool-hero">
      <p className="eyebrow">About RAR Index</p>
      <h1>The RAR difference.</h1>
      <p>A home for manga collectors: every edition kept exactly, a shelf worth showing, and prices you can trust because a person checked every one.</p>
    </section>
    <section className="about-difference" aria-label="What makes RAR different">
      <article>
        <span className="about-difference-icon">{icons.editions}</span>
        <h2>Your exact copy, not just the title.</h2>
        <p>A Japanese first print, an English reprint and a 3-in-1 omnibus of One Piece Vol. 1 look alike but sell for very different amounts. RAR lists each one separately, by ISBN, publisher and printing, so you add the copy you actually own.</p>
      </article>
      <article>
        <span className="about-difference-icon">{icons.shelf}</span>
        <h2>A shelf worth showing.</h2>
        <p>Your collection gets its own link. Add notes, pick a theme, and let other collectors like and comment on what you&rsquo;ve built.</p>
      </article>
      <article>
        <span className="about-difference-icon">{icons.checked}</span>
        <h2>Every sale checked by a person.</h2>
        <p>RAR isn&rsquo;t a scraper. Every sale is checked by hand before it counts: right edition, single copy, really sold. Each price links to the original sale, and if there aren&rsquo;t enough checked sales, RAR says so rather than guessing.</p>
      </article>
    </section>
    <section className="tool-content legal-copy">
      <h2>Where the data comes from</h2>
      <ul>
        <li><strong>Catalogue:</strong> publisher pages and book databases such as Open Library and Google Books, checked by a person before an edition is published. Each edition keeps a link to its source.</li>
        <li><strong>Prices:</strong> completed sales of the exact edition, mainly from eBay. Every price links to the original sold listing. A sale is only counted after a person has checked it is the right edition and a single copy.</li>
        <li><strong>Live listings:</strong> copies currently for sale, shown as buying leads only. They never affect a price.</li>
        <li><strong>Exchange rates:</strong> the European Central Bank's published reference rates, used to compare sales in different currencies.</li>
      </ul>

      <h2>How prices are worked out</h2>
      <p>A price is the median (middle) of recent verified sales in the same group: the same edition and printing, and either ungraded or graded copies, never mixed. A chart needs at least three such sales. If there are not enough, RAR says so rather than guessing.</p>

      <h2>What RAR is not</h2>
      <p>RAR is an independent project. It is not affiliated with, endorsed by or sponsored by eBay or any publisher. Prices are a record of past sales, not a valuation or an offer, and not financial advice. See the <Link href="/terms">Terms of use</Link>.</p>

      <h2>Contact</h2>
      <p>For questions, corrections, or a request to remove something, email <a href={`mailto:${SITE_OPERATOR.email}`}>{SITE_OPERATOR.email}</a>. To suggest a manga, use <Link href="/request-edition">Request a manga</Link>.</p>
    </section>
  </main>;
}
