import { normalizeIsbn, type CoverMatchTarget } from "./coverCandidateMatch.ts";
import { isbnAddressableCover, looksLikeImage } from "./vizCover.ts";

// Japanese publishers' own book pages, for the Japanese originals of the
// English lines RAR already reads (VIZ -> Shogakukan, Yen Press -> Square
// Enix, plus Akita Shoten). Checked by hand on 10 Dec 2026 against the
// Japanese editions RAR had no cover for:
//   - Akita Shoten: /books/<ISBN-13>, the page and its og:image both carry the
//     ISBN; 7 of 8 RAR ISBNs found, covers ~484px wide.
//   - Square Enix: /top/comics/detail/<ISBN-13>/ prints the ISBN; the cover
//     is /top/shoei/<ISBN-13>.jpg, ~400px wide.
//   - Shogakukan: /books/<8-digit book code>, and the book code is the ISBN's
//     own digits (978-4-09-122401-9 -> 09122401). The page does not print the
//     ISBN-13, and old print books redirect to their eBook record instead, so
//     a hit is offered as a partial lead from the print page only. Covers are
//     small (~210px).
// Every candidate goes to staff cover review; nothing here verifies a cover.

const HEADERS = { "User-Agent": "RAR-Index-Cover-Research/1.0 (catalogue cover review)", Accept: "text/html" };
type FetchImpl = typeof fetch;

const empty = (emptyReason: string) => ({ candidates: [], emptyReason });

function isJapanese(target: CoverMatchTarget) {
  return /^(?:ja|jpn|japanese)$/i.test(target.language?.trim() ?? "");
}

function pageDigits(html: string) {
  return html.replace(/<script[\s\S]*?<\/script>/gi, " ").replace(/<[^>]+>/g, " ").replace(/[-\s‐－]/g, "");
}

function meta(html: string, property: string) {
  const tag = html.match(new RegExp(`<meta\\b(?=[^>]*property=["']${property}["'])[^>]*>`, "i"))?.[0];
  return tag?.match(/content=["']([^"']+)["']/i)?.[1]?.replace(/&amp;/g, "&") ?? null;
}

function pageTitle(html: string) {
  return html.match(/<title>([^<|｜]+)/i)?.[1]?.trim() ?? null;
}

async function isRealImage(url: string, fetchImpl: FetchImpl) {
  const image = await fetchImpl(url, { cache: "no-store", signal: AbortSignal.timeout(12_000), headers: { ...HEADERS, Accept: "image/*" } });
  if (!image.ok) return false;
  const bytes = new Uint8Array(await image.arrayBuffer());
  return bytes.byteLength >= 3_000 && looksLikeImage(bytes);
}

function usableIsbn(target: CoverMatchTarget) {
  const addressable = isbnAddressableCover(target);
  if (!addressable.usable) return { error: addressable.reason ?? "This edition needs a distinct cover source." };
  const isbn = normalizeIsbn(target.isbn13);
  if (!/^9784\d{9}$/.test(isbn)) return { error: "A Japanese ISBN-13 (978-4-...) is required." };
  return { isbn };
}

export async function findAkitaShotenCover(target: CoverMatchTarget, fetchImpl: FetchImpl = fetch) {
  if (!isJapanese(target) || !/akita|秋田/i.test(target.publisher ?? "")) return empty("Akita Shoten is checked for its Japanese editions only.");
  const checked = usableIsbn(target);
  if ("error" in checked) return empty(checked.error!);
  const { isbn } = checked;
  const pageUrl = `https://www.akitashoten.co.jp/books/${isbn}`;
  const page = await fetchImpl(pageUrl, { cache: "no-store", signal: AbortSignal.timeout(15_000), headers: HEADERS });
  if (page.status === 404) return empty("Akita Shoten has no page for this ISBN.");
  if (!page.ok) throw new Error(`Akita Shoten returned ${page.status}`);
  const html = await page.text();
  if (!pageDigits(html).includes(isbn)) return empty("The Akita Shoten page does not print this ISBN-13.");
  const image = meta(html, "og:image");
  if (!image || !image.startsWith("https://") || !image.includes(`/book_entities/${isbn}/`)) return empty("The Akita Shoten page shows no cover for this ISBN.");
  if (!await isRealImage(image, fetchImpl)) return empty("The Akita Shoten cover image could not be downloaded.");
  return { candidates: [{
    sourceName: "Akita Shoten" as const,
    externalId: pageUrl,
    coverImageUrl: image,
    sourceRecordUrl: pageUrl,
    candidateTitle: pageTitle(html),
    candidatePublisher: "Akita Shoten",
    candidateLanguage: "Japanese",
    candidateIsbn13: isbn,
    matchScore: 88,
    matchConfidence: "strong" as const,
    matchReasons: ["Akita Shoten book page (the publisher)", "The page prints this edition's exact ISBN-13", "The cover image is filed under the same ISBN"],
    rawPayload: { importer: "akita_shoten_isbn", lookup_url: pageUrl, target_isbn_13: isbn },
  }] };
}

export async function findSquareEnixCover(target: CoverMatchTarget, fetchImpl: FetchImpl = fetch) {
  if (!isJapanese(target) || !/square\s*enix|スクウェア/i.test(target.publisher ?? "")) return empty("Square Enix is checked for its Japanese editions only.");
  const checked = usableIsbn(target);
  if ("error" in checked) return empty(checked.error!);
  const { isbn } = checked;
  const pageUrl = `https://magazine.jp.square-enix.com/top/comics/detail/${isbn}/`;
  const page = await fetchImpl(pageUrl, { cache: "no-store", signal: AbortSignal.timeout(15_000), headers: HEADERS });
  if (page.status === 404) return empty("Square Enix has no page for this ISBN.");
  if (!page.ok) throw new Error(`Square Enix returned ${page.status}`);
  const html = await page.text();
  if (!pageDigits(html).includes(isbn)) return empty("The Square Enix page does not print this ISBN-13.");
  const image = `https://magazine.jp.square-enix.com/top/shoei/${isbn}.jpg`;
  if (!await isRealImage(image, fetchImpl)) return empty("Square Enix has no cover image for this ISBN.");
  return { candidates: [{
    sourceName: "Square Enix" as const,
    externalId: pageUrl,
    coverImageUrl: image,
    sourceRecordUrl: pageUrl,
    candidateTitle: pageTitle(html),
    candidatePublisher: "Square Enix",
    candidateLanguage: "Japanese",
    candidateIsbn13: isbn,
    matchScore: 88,
    matchConfidence: "strong" as const,
    matchReasons: ["Square Enix comic page (the publisher)", "The page prints this edition's exact ISBN-13", "The cover image is filed under the same ISBN"],
    rawPayload: { importer: "square_enix_isbn", lookup_url: pageUrl, target_isbn_13: isbn },
  }] };
}

/** Shogakukan's 8-digit book code: the ISBN-13's digits 5-12 (978-4-[09xxxxxx]-c). */
export function shogakukanBookCode(isbn13: string | null | undefined) {
  const isbn = normalizeIsbn(isbn13);
  return /^978409\d{7}$/.test(isbn) ? isbn.slice(4, 12) : null;
}

export async function findShogakukanCover(target: CoverMatchTarget, fetchImpl: FetchImpl = fetch) {
  if (!isJapanese(target) || !/shogakukan|小学館/i.test(target.publisher ?? "")) return empty("Shogakukan is checked for its Japanese editions only.");
  const checked = usableIsbn(target);
  if ("error" in checked) return empty(checked.error!);
  const code = shogakukanBookCode(checked.isbn);
  if (!code) return empty("This ISBN is not a Shogakukan (978-4-09) ISBN.");
  const pageUrl = `https://www.shogakukan.co.jp/books/${code}`;
  const page = await fetchImpl(pageUrl, { cache: "no-store", signal: AbortSignal.timeout(15_000), headers: HEADERS });
  if (page.status === 404) return empty("Shogakukan has no page for this book code.");
  if (!page.ok) throw new Error(`Shogakukan returned ${page.status}`);
  let finalPath = "";
  try { finalPath = new URL(page.url || pageUrl).pathname; } catch { /* treated as unexpected below */ }
  if (finalPath !== `/books/${code}`) return empty("Shogakukan only lists this book as an eBook now, so its cover may not be the print cover.");
  const html = await page.text();
  const image = `https://www.shogakukan.co.jp/thumbnail/snsbooks/${code}`;
  if (!await isRealImage(image, fetchImpl)) return empty("Shogakukan has no cover image for this book.");
  return { candidates: [{
    sourceName: "Shogakukan" as const,
    externalId: pageUrl,
    coverImageUrl: image,
    sourceRecordUrl: pageUrl,
    candidateTitle: pageTitle(html),
    candidatePublisher: "Shogakukan",
    candidateLanguage: "Japanese",
    candidateIsbn13: checked.isbn,
    matchScore: 72,
    matchConfidence: "partial" as const,
    matchReasons: [
      "Shogakukan print book page (the publisher)",
      `Found by book code ${code}, which is this ISBN's own digits; the page itself does not print the ISBN-13`,
      "Small image (about 210px wide); check the title and volume before approving",
    ],
    rawPayload: { importer: "shogakukan_book_code", lookup_url: pageUrl, target_isbn_13: checked.isbn, book_code: code },
  }] };
}
