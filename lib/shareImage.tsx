import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import sharp from "sharp";
import type { GalleryTheme } from "@/lib/collectorGalleryTheme";

// The pictures shown when a RAR link is shared in a chat or on social media.
export const SHARE_SIZE = { width: 1200, height: 630 };
// Shelves and sales change, so these are kept for an hour, not for good.
const HEADERS = { "Cache-Control": "public, max-age=3600, s-maxage=3600, stale-while-revalidate=86400" };

export type ShareBook = { src: string; ratio: number };

async function respond(element: React.ReactElement) {
  const [latin, extended] = await Promise.all([
    readFile(join(process.cwd(), "assets/fonts/archivo-latin-700-normal.woff")),
    readFile(join(process.cwd(), "assets/fonts/archivo-latin-ext-700-normal.woff")),
  ]);
  const drawn = new ImageResponse(element, { ...SHARE_SIZE, fonts: [
    { name: "Archivo", data: latin, weight: 700, style: "normal" }, { name: "Archivo Extended", data: extended, weight: 700, style: "normal" },
  ] });
  // ImageResponse only makes PNGs, over 1 MB for a full cabinet. WhatsApp and
  // others skip pictures that size, so it is sent as a much smaller JPEG.
  const picture = await sharp(Buffer.from(await drawn.arrayBuffer())).jpeg({ quality: 82, mozjpeg: true }).toBuffer();
  return new Response(new Uint8Array(picture), { headers: { ...HEADERS, "Content-Type": "image/jpeg" } });
}

/** A reviewed catalogue cover, resized. Null when its site does not answer: the picture is made without it. */
export async function shareCover(url: string | null | undefined, width = 400): Promise<ShareBook | null> {
  if (!url || !/^https?:/.test(url)) return null;
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(3000), referrerPolicy: "no-referrer" });
    if (!response.ok) return null;
    const { data, info } = await sharp(Buffer.from(await response.arrayBuffer())).rotate().resize({ width }).flatten({ background: "#fff" }).jpeg({ quality: 84 }).toBuffer({ resolveWithObject: true });
    return { src: `data:image/jpeg;base64,${data.toString("base64")}`, ratio: Math.max(1.25, Math.min(1.7, info.height / info.width)) };
  } catch { return null; }
}

function Book({ book, width, left, bottom, ratio = book.ratio }: { book: ShareBook; width: number; left: number; bottom: number; ratio?: number }) {
  const height = Math.round(width * ratio);
  return <div style={{ position: "absolute", left, top: bottom - height, width: width + 25, height, display: "flex" }}>
    {/* eslint-disable-next-line @next/next/no-img-element */}
    <img src={book.src} alt="" width={width} height={height} style={{ objectFit: "cover" }} />
    <div style={{ width: 9, height, backgroundImage: "linear-gradient(90deg, #b9b2a3, #f3eee2)" }} />
    {/* The shade it throws. A gradient, because real blurred shadows took seconds to draw. */}
    <div style={{ width: 16, height, backgroundImage: "linear-gradient(90deg, rgba(0,0,0,.5), rgba(0,0,0,0))" }} />
  </div>;
}

const FONT = "Archivo, Archivo Extended";
const ROOMS: Record<GalleryTheme, { room: string; ink: string; accent: string; plaque: string }> = {
  studio: { room: "#131518", ink: "#f2eadf", accent: "#ff7a72", plaque: "#15171a" },
  walnut: { room: "#24150c", ink: "#f2eadf", accent: "#d9b46e", plaque: "#1c1003" },
  museum: { room: "#f1ede6", ink: "#16161a", accent: "#b3121f", plaque: "#26231f" },
  vault: { room: "#171a20", ink: "#f2eadf", accent: "#cfd6e0", plaque: "#1c1003" },
  lacquer: { room: "#240505", ink: "#f2eadf", accent: "#e3b25e", plaque: "#1c1003" },
  tokyo: { room: "#08151b", ink: "#f2eadf", accent: "#ff86b3", plaque: "#2a1206" },
};
// Case positions in the rendered cabinet at 1200 wide; see in-hand.css.
const CASES = { left: { centre: 213, plaque: 141 }, main: { centre: 600, plaque: 250 }, right: { centre: 987, plaque: 141 } };

export type ShareCase = { books: ShareBook[]; name: string; note?: string };

/** A gallery's top cabinet, in its own finish, as on the collector's page. */
export async function cabinetShareImage({ theme, heading, side, cases }: { theme: GalleryTheme; heading: string; side: string; cases: Partial<Record<keyof typeof CASES, ShareCase>> }) {
  const colours = ROOMS[theme];
  const cabinet = await sharp(join(process.cwd(), "public/galleries", `${theme}-wide.webp`)).resize({ width: 1200 }).jpeg({ quality: 88 }).toBuffer();
  return respond(<div style={{ width: 1200, height: 630, display: "flex", position: "relative", overflow: "hidden", background: colours.room, color: colours.ink, fontFamily: FONT, fontWeight: 700 }}>
    <div style={{ position: "absolute", left: 0, top: 0, width: 1200, height: 80, padding: "0 44px", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
      <div style={{ display: "flex", fontSize: 42, letterSpacing: "-0.05em" }}>{heading}</div>
      <div style={{ display: "flex", fontSize: 25, letterSpacing: "-0.02em", color: colours.accent }}>{side}</div>
    </div>
    <div style={{ position: "absolute", left: 0, top: 80, width: 1200, height: 550, display: "flex", overflow: "hidden" }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={`data:image/jpeg;base64,${cabinet.toString("base64")}`} alt="" width={1200} height={589} style={{ position: "absolute", left: 0, top: 0 }} />
      {(Object.keys(CASES) as Array<keyof typeof CASES>).flatMap((at) => {
        const shown = cases[at];
        if (!shown?.books.length) return [];
        const width = at === "main" ? 212 : 194;
        const step = 47;
        const start = CASES[at].centre - (width + 9 + step * (shown.books.length - 1)) / 2;
        // Volume 1 stands in front, so the last volume is drawn first.
        return shown.books.map((book, index) => <Book key={`${at}-${index}`} book={book} ratio={shown.books[0].ratio} width={width} left={start + step * index} bottom={464} />).reverse();
      })}
      {(Object.keys(CASES) as Array<keyof typeof CASES>).map((at) => {
        const shown = cases[at];
        const { centre, plaque } = CASES[at];
        return shown?.books.length ? <div key={at} style={{ position: "absolute", left: centre - plaque / 2, top: 504, width: plaque, height: 43, padding: "0 16px", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", color: colours.plaque, lineHeight: 1.05 }}>
          <div style={{ display: "block", maxWidth: plaque - 32, fontSize: at === "main" ? 20 : shown.name.length > 13 ? 13 : 17, letterSpacing: "-0.05em", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{shown.name}</div>
          {shown.note ? <div style={{ display: "flex", fontSize: 13 }}>{shown.note}</div> : null}
        </div> : null;
      })}
    </div>
  </div>);
}

/** One edition: its cover beside its name and the facts RAR holds. */
export async function editionShareImage({ name, facts, evidence, book }: { name: string; facts: string; evidence: string; book: ShareBook | null }) {
  const width = 348;
  return respond(<div style={{ width: 1200, height: 630, display: "flex", position: "relative", background: "#fffefa", color: "#17181b", fontFamily: FONT, fontWeight: 700 }}>
    {book ? <div style={{ position: "absolute", left: 0, top: 0, width: 500, height: 630, display: "flex", background: "#24150c", backgroundImage: "linear-gradient(180deg, #4b2d19, #1d110a)" }}>
      <Book book={book} width={width} left={71} bottom={Math.round(315 + (width * book.ratio) / 2)} />
    </div> : null}
    <div style={{ position: "absolute", left: book ? 556 : 80, top: 0, width: book ? 588 : 1040, height: 630, padding: "64px 0", display: "flex", flexDirection: "column", justifyContent: "space-between" }}>
      <Logo />
      <div style={{ display: "flex", flexDirection: "column" }}>
        <div style={{ display: "block", fontSize: name.length > 46 ? 46 : name.length > 26 ? 58 : 72, lineHeight: 1, letterSpacing: "-0.055em", lineClamp: 4 }}>{name}</div>
        {facts ? <div style={{ display: "flex", marginTop: 24, fontSize: 25, lineHeight: 1.3, color: "#5d6067", letterSpacing: "-0.02em" }}>{facts}</div> : null}
      </div>
      <div style={{ display: "flex", fontSize: 28, letterSpacing: "-0.03em", color: "#b3271f" }}>{evidence}</div>
    </div>
  </div>);
}

function Logo() {
  return <div style={{ display: "flex", alignItems: "center", fontSize: 30, letterSpacing: "-0.03em" }}>
    <div style={{ width: 44, height: 44, marginRight: 14, display: "flex", alignItems: "center", justifyContent: "center", background: "#c43231", color: "#fff", fontSize: 28 }}>R</div>RAR Index
  </div>;
}
