import Link from "next/link";
import type { Metadata } from "next";
import PublicHeader from "@/components/PublicHeader";
import "./identify.css";

export const metadata: Metadata = {
  title: "How to spot a true first print | RAR Index",
  description: "A step-by-step guide to checking whether a Japanese or English manga volume is a first printing, using the copyright page.",
};

// A visual, step-by-step first-print guide (19 Dec 2026), replacing the old
// single-example page. Illustrations are drawn in HTML so the Japanese text
// stays sharp; they are typical layouts, not any one publisher's page.
export default function IdentifyPage() {
  return <main className="public-page fp-guide">
    <PublicHeader />

    <section className="fp-hero">
      <div>
        <p className="fp-kicker">First-print guide</p>
        <h1>How to spot a true first print.</h1>
        <p className="fp-hero-callout">This is what we see people get wrong the most when buying manga.</p>
        <p>The cover can&apos;t tell you. The listing title can&apos;t tell you. One small page inside the book can, and it takes about ten seconds once you know where to look.</p>
      </div>
      <ol className="fp-hero-steps" aria-label="The short version">
        <li><b>1</b><span>Find the copyright page</span></li>
        <li><b>2</b><span>Find the printing line</span></li>
        <li><b>3</b><span>Read the right number</span></li>
      </ol>
    </section>

    <nav className="fp-tabs" aria-label="Jump to">
      <a href="#japanese">Japanese editions <span>第1刷</span></a>
      <a href="#english">English editions <span>10 9 8 … 1</span></a>
      <a href="#red-flags">Red flags</a>
    </nav>

    {/* ---------------------------------------------------------- Japanese */}
    <section className="fp-track" id="japanese" aria-labelledby="fp-japanese">
      <header className="fp-track-head">
        <h2 id="fp-japanese">Japanese editions <span className="fp-track-tag" lang="ja">第1刷</span></h2>
        <p className="fp-track-rule">Read the last line of the colophon.</p>
      </header>

      <div className="fp-step">
        <span className="fp-step-no">1</span>
        <div>
          <h3>Turn to the very back of the book.</h3>
          <p>Japanese manga put the publishing details in a small box near the last page, called the <b>okuzuke (奥付)</b>. It lists the title, author, publisher and the printing history.</p>
        </div>
      </div>

      <div className="fp-step">
        <span className="fp-step-no">2</span>
        <div>
          <h3>Find the dated printing lines.</h3>
          <p>Each line is a date followed by <b>第◯刷発行</b>, meaning &ldquo;printing no. ◯ issued&rdquo;. A reprint keeps the original first-print line <em>and</em> adds its own line underneath.</p>
          <div className="fp-compare">
            <figure className="fp-colophon is-good">
              <figcaption><span className="fp-badge is-good">1st print</span></figcaption>
              <div className="fp-colophon-page" lang="ja">
                <p className="fp-c-title">作品タイトル　1</p>
                <p className="fp-c-meta">著者　作者名<br />発行所　出版社名</p>
                <p className="fp-c-line is-key">2016年6月8日　第1刷発行</p>
                <p className="fp-c-isbn">ISBN978-4-08-000000-0</p>
              </div>
              <p className="fp-note">Only one line, and it says <b>第1刷</b>. That&apos;s a first printing.</p>
            </figure>
            <figure className="fp-colophon is-bad">
              <figcaption><span className="fp-badge is-bad">Reprint</span></figcaption>
              <div className="fp-colophon-page" lang="ja">
                <p className="fp-c-title">作品タイトル　1</p>
                <p className="fp-c-meta">著者　作者名<br />発行所　出版社名</p>
                <p className="fp-c-line is-faded">2016年6月8日　第1刷発行</p>
                <p className="fp-c-line is-key">2020年10月7日　第47刷発行</p>
                <p className="fp-c-isbn">ISBN978-4-08-000000-0</p>
              </div>
              <p className="fp-note">第1刷 is still printed, but the <b>last line</b> is your copy: the 47th printing.</p>
            </figure>
          </div>
        </div>
      </div>

      <div className="fp-step">
        <span className="fp-step-no">3</span>
        <div>
          <h3>Know the words.</h3>
          <dl className="fp-glossary" lang="ja">
            <div><dt>第1刷</dt><dd lang="en">1st printing. What collectors want.</dd></div>
            <div><dt>第2刷 · 第15刷</dt><dd lang="en">2nd, 15th printing. A reprint.</dd></div>
            <div><dt>初版第1刷</dt><dd lang="en">First edition, first printing. Some publishers write it this way.</dd></div>
            <div><dt>初版</dt><dd lang="en">&ldquo;First edition&rdquo; on its own isn&apos;t enough: 初版第20刷 is still a 20th printing.</dd></div>
          </dl>
        </div>
      </div>
    </section>

    {/* ----------------------------------------------------------- English */}
    <section className="fp-track" id="english" aria-labelledby="fp-english">
      <header className="fp-track-head">
        <h2 id="fp-english">English editions <span className="fp-track-tag">10 9 8 … 1</span></h2>
        <p className="fp-track-rule">Read the lowest number in the number line.</p>
      </header>

      <div className="fp-step">
        <span className="fp-step-no">1</span>
        <div>
          <h3>Open the copyright page at the front.</h3>
          <p>VIZ, Kodansha, Dark Horse, Yen Press and most English publishers print it on the back of the title page, in small type near the bottom.</p>
        </div>
      </div>

      <div className="fp-step">
        <span className="fp-step-no">2</span>
        <div>
          <h3>Find the row of numbers.</h3>
          <p>It&apos;s called the <b>number line</b>. Each time the book is reprinted, the printer removes the lowest number. So the lowest number left is the printing you&apos;re holding.</p>
          <div className="fp-compare">
            <figure className="fp-copyright is-good">
              <figcaption><span className="fp-badge is-good">1st print</span></figcaption>
              <div className="fp-copyright-page">
                <p>Published by Publisher Name<br />P.O. Box 00000, City</p>
                <p className="fp-numline">10 9 8 7 6 5 4 3 2 <mark>1</mark></p>
                <p>First printing, July 2003</p>
              </div>
              <p className="fp-note">The line still ends in <b>1</b>: a first printing.</p>
            </figure>
            <figure className="fp-copyright is-bad">
              <figcaption><span className="fp-badge is-bad">5th print</span></figcaption>
              <div className="fp-copyright-page">
                <p>Published by Publisher Name<br />P.O. Box 00000, City</p>
                <p className="fp-numline">10 9 8 7 6 <mark>5</mark></p>
                <p>First printing, July 2003</p>
              </div>
              <p className="fp-note">Lowest number is <b>5</b>: the fifth printing, even though it still says &ldquo;First printing&rdquo;.</p>
            </figure>
          </div>
        </div>
      </div>

      <div className="fp-step">
        <span className="fp-step-no">3</span>
        <div>
          <h3>Trust the numbers, not the words.</h3>
          <p>Many publishers keep the original <b>&ldquo;First printing, Month Year&rdquo;</b> or <b>&ldquo;First edition&rdquo;</b> line on every reprint. It tells you when the book first came out, not which printing you have. The number line decides. Some books also number up the other way (<span className="fp-mono">1 2 3 4 5 …</span>); the rule is the same: the lowest number shown.</p>
        </div>
      </div>
    </section>

    {/* --------------------------------------------------------- Red flags */}
    <section className="fp-flags" id="red-flags" aria-labelledby="fp-flags">
      <h2 id="fp-flags">Red flags</h2>
      <p className="fp-track-rule">None of these prove a first print.</p>
      <ul>
        <li><b>&ldquo;1st edition&rdquo; in the title.</b> Edition isn&apos;t printing, and sellers often guess.</li>
        <li><b>A release date.</b> A book bought on release day can still be a later printing.</li>
        <li><b>The cover or the obi.</b> Reprints usually look the same from the outside.</li>
        <li><b>A stock photo.</b> If the listing doesn&apos;t show the copyright page, ask for it.</li>
      </ul>
    </section>

    <section className="fp-cta">
      <div>
        <h2>Checked it? See what it&apos;s worth.</h2>
        <p>RAR edition pages keep first-print sales separate from other printings, so you compare like with like.</p>
      </div>
      <div className="fp-cta-actions">
        <Link className="fp-btn is-primary" href="/browse">Find your edition</Link>
        <Link className="fp-btn" href="/buy-manga">Browse listings</Link>
      </div>
      <p className="fp-small">Publisher practices vary, especially for older or very recent books. RAR only calls a copy a first print when there is proof; everything else is listed as a later printing.</p>
    </section>
  </main>;
}
