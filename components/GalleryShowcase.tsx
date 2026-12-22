"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import Link from "next/link";
import { GALLERY_THEMES, type GalleryTheme } from "@/lib/collectorGalleryTheme";

// The homepage gallery preview: the same books stay put while the cabinet and
// room change around them, so it reads as one collection in six finishes.
// Free and unlockable finishes alternate. Nothing is downloaded ahead of time:
// each picture loads just before it is shown.
const ORDER: GalleryTheme[] = ["walnut", "vault", "tokyo", "museum", "lacquer", "studio"];
const HOLD_MS = 4500;

function mediaStore(query: string) {
  return {
    subscribe(onChange: () => void) {
      const media = window.matchMedia(query);
      media.addEventListener("change", onChange);
      return () => media.removeEventListener("change", onChange);
    },
    read: () => window.matchMedia(query).matches,
  };
}
const reducedMotion = mediaStore("(prefers-reduced-motion: reduce)");

export default function GalleryShowcase({ children }: { children: ReactNode }) {
  const [{ theme, previous }, setShown] = useState<{ theme: GalleryTheme; previous: GalleryTheme | null }>({ theme: "walnut", previous: null });
  const [choice, setChoice] = useState<boolean | null>(null); // the visitor's own play or pause
  const [held, setHeld] = useState(false); // pointer or keyboard focus is on the card
  const [visible, setVisible] = useState(false);
  const card = useRef<HTMLDivElement>(null);
  const request = useRef(0);
  const prefersStill = useSyncExternalStore(reducedMotion.subscribe, reducedMotion.read, () => false);
  const playing = choice ?? !prefersStill;
  const details = GALLERY_THEMES.find((option) => option.id === theme)!;

  // Wait for the picture, so a slow connection never fades to an empty cabinet.
  async function show(next: GalleryTheme) {
    const ticket = ++request.current;
    const picture = new Image();
    picture.src = `/galleries/${next}-${window.matchMedia("(max-width: 700px)").matches ? "phone" : "wide"}.webp`;
    try { await picture.decode(); } catch { return; }
    if (ticket === request.current) setShown((current) => current.theme === next ? current : { theme: next, previous: current.theme });
  }

  useEffect(() => {
    const element = card.current;
    if (!element) return;
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting), { threshold: .35 });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!playing || held || !visible) return;
    const timer = window.setInterval(() => { if (!document.hidden) void show(ORDER[(ORDER.indexOf(theme) + 1) % ORDER.length]); }, HOLD_MS);
    return () => window.clearInterval(timer);
  }, [playing, held, visible, theme]);

  const layers = previous ? [previous, theme] : [theme];
  return <div className="rar-concept-join-preview" ref={card} data-room={theme} role="group" aria-label="Gallery cabinets to choose from"
    onPointerEnter={(event) => { if (event.pointerType === "mouse") setHeld(true); }} onPointerLeave={() => setHeld(false)}
    onFocus={(event) => { if (event.target.matches(":focus-visible")) setHeld(true); }} onBlur={() => setHeld(false)}>
    {layers.map((layer) => <span className="rar-showcase-room" data-room={layer} data-new={layer === theme && previous !== null} aria-hidden="true" key={layer} />)}
    <div className="rar-concept-join-preview-heading">
      <span className="rar-concept-join-avatar" aria-hidden="true">O</span>
      <div><span>FICTIONAL COLLECTOR GALLERY</span><h3>The Opening Chapter</h3><p>One collection, six cabinets.</p></div>
      <Link className="rar-concept-join-preview-link" href={`/demo?cabinet=${theme}#gallery`}>Explore gallery ↗</Link>
    </div>
    <Link className="rar-showcase-cabinet" href={`/demo?cabinet=${theme}#gallery`} tabIndex={-1} aria-label="Explore this example gallery">
      <div className="rar-cabinet is-preview" data-cabinet={theme}>
        <div className="rar-cabinet-top">
          {layers.map((layer) => <span className="rar-cabinet-skin" data-cabinet={layer} data-new={layer === theme && previous !== null} aria-hidden="true" key={layer} />)}
          {children}
        </div>
      </div>
    </Link>
    <div className="rar-showcase-foot">
      <p><strong>{details.name}</strong><span>{details.unlockable ? "Unlockable" : "Free"}</span></p>
      <div className="rar-showcase-picks">
        {ORDER.map((option) => {
          const { name } = GALLERY_THEMES.find((entry) => entry.id === option)!;
          return <button type="button" key={option} data-swatch={option} aria-pressed={option === theme} aria-label={`Show the ${name} cabinet`} title={name}
            onClick={() => { setChoice(false); void show(option); }}><span aria-hidden="true" /></button>;
        })}
        <button type="button" className="rar-showcase-play" onClick={() => { setChoice(!playing); setHeld(false); }} aria-label={playing ? "Pause the slideshow" : "Play the slideshow"}>
          <svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true">{playing ? <path d="M2.5 1.5h2.4v9H2.5zM7.1 1.5h2.4v9H7.1z" fill="currentColor" /> : <path d="M3 1.2 10.6 6 3 10.8z" fill="currentColor" />}</svg>
        </button>
      </div>
    </div>
  </div>;
}
