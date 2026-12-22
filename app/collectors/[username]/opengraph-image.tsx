import { arrangeCabinet } from "@/lib/galleryCabinet";
import { cabinetShareImage, shareCover, SHARE_SIZE, type ShareCase } from "@/lib/shareImage";
import type { DemoBookEdition, DemoWallRun } from "@/app/design-concept/collector/DemoBookShelf";
import { loadShelf } from "./loadShelf";

export const alt = "A collector's manga gallery on RAR Index";
export const size = SHARE_SIZE;
export const contentType = "image/jpeg";
export const dynamic = "force-dynamic";

type Piece = { kind: "single"; edition: DemoBookEdition } | { kind: "run"; run: DemoWallRun; members: DemoBookEdition[] };

async function shareCase(piece: Piece | null | undefined): Promise<ShareCase | undefined> {
  if (!piece) return undefined;
  const editions = piece.kind === "run" ? piece.members.slice(0, 5) : [piece.edition];
  const books = (await Promise.all(editions.map((edition) => shareCover(edition.coverUrl)))).filter((book) => book !== null);
  if (piece.kind === "run") return { books, name: piece.run.name, note: `${piece.run.owned} of ${piece.run.catalogued}` };
  return { books, name: piece.edition.series || piece.edition.title || "Manga", note: piece.edition.volumeNumber ? `Vol. ${piece.edition.volumeNumber}` : undefined };
}

export default async function Image({ params }: { params: Promise<{ username: string }> }) {
  const shelf = await loadShelf((await params).username);
  if (!shelf) return cabinetShareImage({ theme: "walnut", heading: "Collector galleries", side: "RAR INDEX", cases: {} });
  // The same books in the same places as the top of the collector's cabinet.
  const pieces: Piece[] = [];
  const seen = new Set<string>();
  for (const edition of shelf.wallEditions) {
    const { run } = edition;
    if (!run) pieces.push({ kind: "single", edition });
    else if (!seen.has(run.key)) {
      seen.add(run.key);
      pieces.push({ kind: "run", run, members: shelf.wallEditions.filter((other) => other.run?.key === run.key)
        .sort((a, b) => run.slots.indexOf(a.volumeNumber?.trim() ?? "") - run.slots.indexOf(b.volumeNumber?.trim() ?? "")) });
    }
  }
  const { main, sides } = arrangeCabinet(pieces, 6);
  const [centre, left, right] = await Promise.all([main, sides[0], sides[1]].map(shareCase));
  return cabinetShareImage({
    theme: shelf.galleryTheme, heading: `${shelf.displayName}’s shelf`, side: `${shelf.editions.length} manga on RAR Index`,
    cases: { ...(centre ? { main: centre } : {}), ...(left ? { left } : {}), ...(right ? { right } : {}) },
  });
}
