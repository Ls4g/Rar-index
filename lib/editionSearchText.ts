import { englishTitle, publisherDisplayName } from "./editionDisplay.ts";

export type SearchEdition = {
  title: string | null; series: string | null; volume_number: string | null; language: string | null; publisher: string | null;
  isbn_13: string | null; edition_statement: string | null; collectible_type: string | null; issue_number_label: string | null; issue_year: number | string | null;
};

/** The edition's name as a searcher would type it, always with its volume and never two editions apart only by language. */
export function editionSearchName(edition: SearchEdition) {
  if (edition.collectible_type === "zasshi") {
    return [edition.series || edition.title || "Manga magazine", edition.issue_number_label, edition.issue_year].filter(Boolean).join(" ");
  }
  const title = (englishTitle(edition) || edition.series || "Manga").trim();
  const volume = edition.volume_number?.trim();
  const hasVolume = !volume || new RegExp(`(^|\\D)0*${volume.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(\\D|$)`).test(title);
  return `${title}${hasVolume ? "" : `, Vol. ${volume}`}${edition.language === "Japanese" ? " (Japanese)" : ""}`;
}

/** Title and description for search results. Prices are only mentioned when RAR has verified sales. */
export function editionSearchText(edition: SearchEdition, sales: number, firstPrintSales: number) {
  const name = editionSearchName(edition);
  const facts = [edition.publisher ? publisherDisplayName(edition.publisher) : null, edition.language ? `${edition.language} edition` : null,
    edition.edition_statement, edition.isbn_13 ? `ISBN ${edition.isbn_13}` : null].filter(Boolean).join(", ");
  const evidence = sales
    ? `See what it sold for: ${sales} verified ${sales === 1 ? "sale" : "sales"}${firstPrintSales ? `, ${firstPrintSales} of ${firstPrintSales === 1 ? "a proven first print" : "proven first prints"}` : ""}, linked to the original listings.`
    : "Check the exact edition and cover, and add it to your shelf.";
  return {
    title: `${name} — ${sales ? "sale prices and edition details" : "edition details"} | RAR Index`,
    description: `${name}${facts ? `: ${facts}` : ""}. ${evidence}`,
  };
}
