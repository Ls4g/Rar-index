// How a collector's display fills the cabinet. The top cabinet has one wide
// case and two single cases: the first series run takes the wide case and the
// first two single books the others, in the collector's own order. Everything
// else goes on matching shelves underneath, so the cabinet grows with the
// display and no chosen book is ever dropped.
export type CabinetPiece = { kind: "single" } | { kind: "run"; run: { slots: string[] } };

/** Places a piece takes on a shelf. A run is a stack, so it needs more room. */
export function pieceWidth(piece: CabinetPiece, shelfPlaces: number) {
  if (piece.kind === "single") return 1;
  return Math.min(shelfPlaces, piece.run.slots.length > 6 ? 3 : 2);
}

export function arrangeCabinet<T extends CabinetPiece>(pieces: T[], shelfPlaces: number) {
  const main = pieces.find((piece) => piece.kind === "run") ?? pieces[0] ?? null;
  const singles = pieces.filter((piece) => piece.kind === "single" && piece !== main);
  const sides = singles.slice(0, 2);
  const rest = pieces.filter((piece) => piece !== main && !sides.includes(piece));

  const shelves: T[][] = [];
  let used = shelfPlaces;
  for (const piece of rest) {
    const width = pieceWidth(piece, shelfPlaces);
    if (used + width > shelfPlaces) { shelves.push([]); used = 0; }
    shelves[shelves.length - 1].push(piece);
    used += width;
  }
  // Even out the last two shelves so one book is not left alone under a full row.
  const last = shelves[shelves.length - 1];
  const above = shelves[shelves.length - 2];
  if (last && above && [...last, ...above].every((piece) => piece.kind === "single")) {
    while (above.length - last.length > 1) last.unshift(above.pop()!);
  }
  return { main, sides, shelves };
}
