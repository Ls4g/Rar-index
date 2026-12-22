"use client";

import type { DemoBookEdition } from "./DemoBookShelf";

// Japanese tankobon read right to left, so the spine is on the right of the
// front cover. Showing a Shueisha volume with a left-hand spine would be the
// kind of detail a collector notices at once.
export function binding(edition: DemoBookEdition) {
  return edition.language === "Japanese" ? "rtl" : "ltr";
}

function coverRatio(img: HTMLImageElement) {
  return Math.max(1.25, Math.min(1.7, img.naturalHeight / img.naturalWidth));
}

// Covers are not all the same shape, and forcing them into one box cropped the
// top of some (the "JUMP COMICS" line). Each book takes the height of its own
// cover image instead, within sane limits for a broken or odd-shaped file.
// Volumes of one run are the exception: the real books are all one size, so
// the stack uses its middle ratio and an odd scan is trimmed to match.
export function fitCover(img: HTMLImageElement | null) {
  if (!img || !img.complete || !img.naturalWidth) return;
  const stack = img.closest<HTMLElement>(".rar-inhand-stack");
  if (stack) {
    const ratios = Array.from(stack.querySelectorAll<HTMLImageElement>(".rar-inhand-front img"))
      .filter((cover) => cover.complete && cover.naturalWidth).map(coverRatio).sort((a, b) => a - b);
    if (ratios.length) stack.style.setProperty("--ratio", ratios[Math.floor((ratios.length - 1) / 2)].toFixed(4));
    return;
  }
  img.closest<HTMLElement>(".rar-inhand-book, .rar-inhand-mini, .rar-cabinet-single")?.style.setProperty("--ratio", coverRatio(img).toFixed(4));
}

/** The faces of one 3D book. The parent sets --w, --d and --ratio and turns it. */
export default function BookFaces({ coverUrl, alt, eager = false }: { coverUrl: string | null | undefined; alt: string; eager?: boolean }) {
  return <>
    <span className="rar-inhand-face rar-inhand-front">
      {/* Reviewer-approved external catalogue image, as in EditionCover. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={coverUrl ?? ""} alt={alt} loading={eager ? "eager" : "lazy"} referrerPolicy="no-referrer" draggable={false} ref={fitCover} onLoad={(event) => fitCover(event.currentTarget)} />
      <span className="rar-inhand-glare" aria-hidden="true" />
      <span className="rar-inhand-hinge" aria-hidden="true" />
    </span>
    <span className="rar-inhand-face rar-inhand-spine" aria-hidden="true">
      {/* The strip of the cover beside the spine, so the colours wrap round. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={coverUrl ?? ""} alt="" loading={eager ? "eager" : "lazy"} referrerPolicy="no-referrer" draggable={false} />
    </span>
    <span className="rar-inhand-face rar-inhand-pages" aria-hidden="true" />
    <span className="rar-inhand-face rar-inhand-top" aria-hidden="true" />
    <span className="rar-inhand-face rar-inhand-bottom" aria-hidden="true" />
  </>;
}
