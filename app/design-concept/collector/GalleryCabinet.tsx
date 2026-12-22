"use client";

import { useState, useSyncExternalStore, type CSSProperties } from "react";
import type { GalleryTheme } from "@/lib/collectorGalleryTheme";
import { arrangeCabinet, pieceWidth } from "@/lib/galleryCabinet";
import type { DemoBookEdition, DemoWallRun } from "./DemoBookShelf";

// The whole display in one rendered cabinet. The cabinet itself is a picture
// (public/galleries, made in Blender) and the covers stay ordinary <img>
// elements placed over it, so any book fits any finish. Every finish shares
// the same case positions, which is why the layout lives once in in-hand.css
// and a new finish is only four new pictures and a few colours.

export type WallPiece =
  | { kind: "single"; edition: DemoBookEdition; index: number }
  | { kind: "run"; run: DemoWallRun; members: Array<{ edition: DemoBookEdition; index: number }> };

const PHONE = "(max-width: 700px)";
const SHELF_PLACES = { wide: 6, phone: 3 };

export function editionName(edition: DemoBookEdition) {
  const series = edition.series || edition.title || "Manga";
  return edition.volumeNumber ? `${series}, Vol. ${edition.volumeNumber}` : series;
}

// Which volume of a stack the pointer is over: the card you can actually see
// there (volume 1's face, or the strip of a later volume showing to its
// right). `current` is the volume already pulled up; it stays up while the
// pointer is on its strip or on the part lifted above the stack, so the
// lift itself never hands the pointer to the card underneath and makes the
// two flick back and forth. Off every card, nothing is pulled up.
function stackIndexAt(stack: HTMLElement, clientX: number, clientY: number, current: number | null = null): number | null {
  const box = stack.getBoundingClientRect();
  const x = clientX - box.left;
  const y = clientY - box.top;
  const cards = Array.from(stack.children) as HTMLElement[];
  const held = current !== null ? cards[current] : undefined;
  if (held) {
    const right = held.offsetLeft + held.offsetWidth;
    const liftedTop = held.getBoundingClientRect().top - box.top;
    const before = current! > 0 ? cards[current! - 1] : undefined;
    const stripStart = before ? before.offsetLeft + before.offsetWidth : held.offsetLeft;
    const onStrip = x >= stripStart - 6 && x <= right + 6 && y >= liftedTop && y <= held.offsetTop + held.offsetHeight;
    const onLiftedPart = x >= held.offsetLeft && x <= right && y >= liftedTop && y < held.offsetTop;
    if (onStrip || onLiftedPart) return current;
  }
  const hit = document.elementFromPoint(clientX, clientY)?.closest(".rar-inhand-stack-card");
  const index = hit ? cards.indexOf(hit as HTMLElement) : -1;
  return index >= 0 ? index : null;
}

// Covers are not all the same shape, and forcing them into one box cropped the
// top of some (the "JUMP COMICS" line). Each book takes the height of its own
// cover image instead, within sane limits for a broken or odd-shaped file.
export function fitCover(img: HTMLImageElement | null) {
  if (!img || !img.complete || !img.naturalWidth) return;
  const ratio = Math.max(1.25, Math.min(1.7, img.naturalHeight / img.naturalWidth));
  img.closest<HTMLElement>(".rar-inhand-book, .rar-inhand-mini, .rar-inhand-wall-cover, .rar-inhand-stack-card")?.style.setProperty("--ratio", ratio.toFixed(4));
}

function subscribePhone(onChange: () => void) {
  const query = window.matchMedia(PHONE);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

/* Volume 1 stands in front and every later volume stands behind it, a step to
   the right, so each one's edge and number show. Missing volumes keep their
   place as outlines. Moving the pointer across the stack lifts each volume. */
function RunStack({ run, members, onPick }: Extract<WallPiece, { kind: "run" }> & { onPick: (index: number) => void }) {
  const [peek, setPeek] = useState<number | null>(null);
  const onWall = new Map(members.map((member) => [member.edition.volumeNumber?.trim() ?? "", member]));
  const extras = new Map(run.extras.map((extra) => [extra.volume, extra]));
  const last = Math.max(run.slots.length - 1, 1);
  // Gaps after the last owned volume have nothing behind them, so they can be see-through.
  const lastOwned = run.slots.findLastIndex((volume) => onWall.has(volume) || extras.has(volume));
  return (
  <ol
    className="rar-inhand-stack"
    style={{ "--n1": last } as CSSProperties}
    aria-label={`${run.name}: ${run.owned} of ${run.catalogued} catalogued volumes`}
    onPointerMove={(event) => {
      if (event.pointerType !== "mouse") return;
      const stack = event.currentTarget;
      const { clientX, clientY } = event;
      setPeek((current) => {
        const held = current;
        const index = stackIndexAt(stack, clientX, clientY, held);
        return index === held ? current : index;
      });
    }}
    onPointerLeave={() => setPeek(null)}
    onClick={(event) => {
      if (event.detail === 0) return; // keyboard: the button handles it
      const index = stackIndexAt(event.currentTarget, event.clientX, event.clientY, peek);
      if (index === null) return;
      // On touch the first tap brings a volume forward; tapping
      // it again picks it up.
      const pointer = (event.nativeEvent as PointerEvent).pointerType;
      if (pointer && pointer !== "mouse" && peek !== index) { setPeek(index); return; }
      const member = onWall.get(run.slots[index]);
      if (member) onPick(member.index);
    }}
  >
    {run.slots.map((volume, slotIndex) => {
      const peeking = peek === slotIndex;
      const place = { "--k": slotIndex, zIndex: run.slots.length - slotIndex } as CSSProperties;
      const peekClass = peeking ? " is-peek" : "";
      const member = onWall.get(volume);
      if (member) return <li key={member.edition.id} className={`rar-inhand-stack-card${peekClass}`} style={place}>
        <button type="button" onFocus={() => setPeek(slotIndex)} onClick={(event) => { if (event.detail === 0) onPick(member.index); }} aria-label={`Pick up ${editionName(member.edition)}`}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={member.edition.coverUrl ?? ""} alt="" loading="lazy" referrerPolicy="no-referrer" draggable={false} ref={fitCover} onLoad={(event) => fitCover(event.currentTarget)} />
          <span className="rar-inhand-stack-num" aria-hidden="true">{volume}</span>
        </button>
      </li>;
      const extra = extras.get(volume);
      if (extra) return <li key={`owned-${volume}`} className={`rar-inhand-stack-card is-shelf${extra.coverUrl ? "" : " is-blank"}${peekClass}`} style={place} aria-label={`Vol. ${volume}, on the shelf`}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {extra.coverUrl ? <img src={extra.coverUrl} alt="" loading="lazy" referrerPolicy="no-referrer" draggable={false} ref={fitCover} onLoad={(event) => fitCover(event.currentTarget)} /> : null}
        <span className="rar-inhand-stack-num" aria-hidden="true">{volume}</span>
      </li>;
      return <li key={`gap-${volume}`} className={`rar-inhand-stack-card is-gap${slotIndex > lastOwned ? " is-tail" : ""}${peekClass}`} style={place} aria-label={`Vol. ${volume}, not in this collection`}>
        <span className="rar-inhand-stack-num" aria-hidden="true">{volume}</span>
      </li>;
    })}
  </ol>
  );
}

function SingleBook({ edition, index, onPick }: { edition: DemoBookEdition; index: number; onPick: (index: number) => void }) {
  return <button type="button" className="rar-cabinet-single" onClick={() => onPick(index)} aria-label={`Pick up ${editionName(edition)}`}>
    <span className="rar-inhand-wall-cover">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={edition.coverUrl ?? ""} alt="" loading="lazy" referrerPolicy="no-referrer" draggable={false} ref={fitCover} onLoad={(event) => fitCover(event.currentTarget)} />
      <span className="rar-inhand-wall-sheen" aria-hidden="true" />
    </span>
  </button>;
}

function PieceBooks({ piece, onPick }: { piece: WallPiece; onPick: (index: number) => void }) {
  return piece.kind === "run" ? <RunStack {...piece} onPick={onPick} /> : <SingleBook edition={piece.edition} index={piece.index} onPick={onPick} />;
}

function runCount(run: DemoWallRun) {
  return run.owned >= run.catalogued ? `Complete · ${run.owned} volumes` : `${run.owned} of ${run.catalogued} volumes`;
}

function Label({ piece, className }: { piece: WallPiece; className: string }) {
  if (piece.kind === "run") return <p className={className} title={piece.run.name}><strong>{piece.run.name}</strong><span>{runCount(piece.run)}</span></p>;
  const { edition } = piece;
  return <p className={className} title={editionName(edition)}><strong>{edition.series || edition.title || "Manga"}</strong>{edition.volumeNumber ? <span>Vol. {edition.volumeNumber}</span> : null}</p>;
}

export default function GalleryCabinet({ pieces, theme, onPick }: { pieces: WallPiece[]; theme: GalleryTheme; onPick: (index: number) => void }) {
  const phone = useSyncExternalStore(subscribePhone, () => window.matchMedia(PHONE).matches, () => false);
  const places = phone ? SHELF_PLACES.phone : SHELF_PLACES.wide;
  const { main, sides, shelves } = arrangeCabinet(pieces, places);
  const cases: Array<{ at: string; piece: WallPiece | undefined }> = [
    { at: "main", piece: main ?? undefined }, { at: "left", piece: sides[0] }, { at: "right", piece: sides[1] },
  ];

  return <div className="rar-cabinet" data-cabinet={theme}>
    <div className="rar-cabinet-top">
      {cases.map(({ at, piece }) => piece ? <div className={`rar-cabinet-case is-${at}`} key={at}><PieceBooks piece={piece} onPick={onPick} /></div> : null)}
      {cases.map(({ at, piece }) => piece ? <Label piece={piece} className={`rar-cabinet-plaque is-${at}`} key={at} /> : null)}
    </div>
    {shelves.map((shelf, shelfIndex) => <div className="rar-cabinet-shelf" key={shelfIndex}>
      <div className="rar-cabinet-shelf-books">
        {shelf.map((piece) => <div className="rar-cabinet-place" key={piece.kind === "run" ? piece.run.key : piece.edition.id} style={{ "--places": pieceWidth(piece, places) } as CSSProperties}>
          <PieceBooks piece={piece} onPick={onPick} />
          <Label piece={piece} className="rar-cabinet-rail-name" />
        </div>)}
      </div>
    </div>)}
  </div>;
}
