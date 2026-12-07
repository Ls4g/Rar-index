import { normalizeIsbn, type CoverMatchTarget } from "./coverCandidateMatch.ts";
import { isbnAddressableCover, looksLikeImage } from "./vizCover.ts";

// Yen Press keeps a page per book: yenpress.com/<ISBN> redirects to
// /titles/<ISBN>-<slug>, which prints the print ISBN (and the eBook's). Two
// covers sit on it:
//   - the book preview's first page, labelled "Cover", at 900 x 1350, filed
//     under the eBook ISBN the same page lists (/uploads/preview/<isbn>/single/001.jpg);
//   - a signed thumbnail of the print ISBN on images.yenpress.com, 408 x 612.
// The preview is preferred for sharpness and the thumbnail is the fallback.
// Either is offered only when the page is this ISBN's own page and prints
// the ISBN, so the match is exact; staff still review every candidate.
const SITE = "https://yenpress.com";
const HEADERS = { "User-Agent": "RAR-Index-Cover-Research/1.0 (catalogue cover review)", Accept: "text/html" };

function decodeAmp(value: string) {
  return value.replace(/&amp;/g, "&");
}

function pageText(html: string) {
  return html.replace(/<script[\s\S]*?<\/script>/gi, " ").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
}

/** The cover images a Yen Press title page offers for a print ISBN. */
export function yenPressCoverImages(html: string, isbn: string) {
  const text = pageText(html);
  // Every ISBN printed on the page, so the preview can be tied to this book.
  const printed = new Set([...text.matchAll(/\b97[89]\d{10}\b/g)].map((match) => match[0]));
  let preview: { url: string; ebookIsbn: string } | null = null;
  const previewMatch = html.match(/(?:https:\/\/yenpress\.com)?\/uploads\/preview\/(97[89]\d{10})\/single\/001\.jpg/);
  // The preview's first page must be labelled "Cover" (the reader lists
  // "Cover", "Title Page", "Contents", ... after its zoom levels).
  if (previewMatch && printed.has(previewMatch[1]) && /\d{2,3}%\s+Cover\b/.test(text)) {
    preview = { url: `${SITE}/uploads/preview/${previewMatch[1]}/single/001.jpg`, ebookIsbn: previewMatch[1] };
  }
  const thumbMatch = html.match(new RegExp(`https://images\\.yenpress\\.com/imgs/${isbn}\\.jpg\\?[^"'\\s<>]+`));
  const thumbnail = thumbMatch ? decodeAmp(thumbMatch[0]) : null;
  return { printsIsbn: printed.has(isbn), preview, thumbnail };
}

export async function findYenPressCover(target: CoverMatchTarget, fetchImpl: typeof fetch = fetch, retryDelayMs = 1500) {
  const empty = (emptyReason: string) => ({ candidates: [], emptyReason });
  if (!/\byen\s*press\b/i.test(target.publisher ?? "")) return empty("Yen Press search is for Yen Press editions only.");
  const isbn = normalizeIsbn(target.isbn13);
  if (!isbn || isbn.length !== 13) return empty("An ISBN-13 is required for Yen Press search.");
  const addressable = isbnAddressableCover(target);
  if (!addressable.usable) return empty(addressable.reason ?? "This edition needs a distinct cover source.");

  const lookupUrl = `${SITE}/${isbn}`;
  const request = () => fetchImpl(lookupUrl, { cache: "no-store", signal: AbortSignal.timeout(15_000), headers: HEADERS });
  let page = await request();
  // Yen Press sometimes answers a burst of lookups with a server error (one of
  // four Soul Eater volumes scanned together got a 500 on 7 Dec; the other
  // three worked). One retry after a short pause.
  if (page.status === 429 || page.status >= 500) {
    await new Promise((resolve) => setTimeout(resolve, retryDelayMs));
    page = await request();
  }
  if (page.status === 404) return empty("Yen Press has no page for this ISBN.");
  if (!page.ok) throw new Error(`Yen Press returned ${page.status}`);
  let finalUrl: URL;
  try { finalUrl = new URL(page.url || lookupUrl); } catch { return empty("Yen Press redirected somewhere unexpected."); }
  if (finalUrl.hostname !== "yenpress.com" || !finalUrl.pathname.startsWith(`/titles/${isbn}`)) {
    return empty("Yen Press did not resolve this ISBN to its own title page.");
  }
  const html = await page.text();
  const found = yenPressCoverImages(html, isbn);
  if (!found.printsIsbn) return empty("The Yen Press page does not print this ISBN-13.");
  const title = html.match(/<title>([^<|]+)/i)?.[1]?.trim() ?? null;
  const canonical = `${finalUrl.origin}${finalUrl.pathname}`;

  const options = [
    found.preview ? { url: found.preview.url, kind: "preview_cover" as const, reason: `The page's book preview, first page "Cover" (filed under the eBook ISBN ${found.preview.ebookIsbn} that the same page lists)` } : null,
    found.thumbnail ? { url: found.thumbnail, kind: "print_thumbnail" as const, reason: "The page's own cover image for this print ISBN (about 408px wide)" } : null,
  ].filter((option): option is NonNullable<typeof option> => Boolean(option));
  if (!options.length) return empty("The Yen Press page shows no cover for this ISBN.");

  for (const option of options) {
    const image = await fetchImpl(option.url, { cache: "no-store", redirect: "error", signal: AbortSignal.timeout(12_000), headers: { ...HEADERS, Accept: "image/*" } });
    if (!image.ok) continue;
    const bytes = new Uint8Array(await image.arrayBuffer());
    if (bytes.byteLength < 5_000 || !looksLikeImage(bytes)) continue;
    return { candidates: [{
      sourceName: "Yen Press" as const,
      externalId: canonical,
      coverImageUrl: option.url,
      sourceRecordUrl: canonical,
      candidateTitle: title,
      candidatePublisher: "Yen Press",
      candidateLanguage: "English",
      candidateIsbn13: isbn,
      matchScore: option.kind === "print_thumbnail" ? 88 : 86,
      matchConfidence: "strong" as const,
      matchReasons: ["Yen Press title page (the publisher)", "The page prints this edition's exact ISBN-13", option.reason],
      rawPayload: { importer: "yen_press_isbn", lookup_url: lookupUrl, target_isbn_13: isbn, source_isbn_13: isbn, image_kind: option.kind },
    }] };
  }
  return empty("The Yen Press cover image could not be downloaded.");
}
