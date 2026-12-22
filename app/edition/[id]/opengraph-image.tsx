import { publisherDisplayName } from "@/lib/editionDisplay";
import { loadEditionShare } from "@/lib/editionShare";
import { editionSearchName } from "@/lib/editionSearchText";
import { editionShareImage, shareCover, SHARE_SIZE } from "@/lib/shareImage";

export const alt = "A manga edition on RAR Index";
export const size = SHARE_SIZE;
export const contentType = "image/jpeg";
export const dynamic = "force-dynamic";

export default async function Image({ params }: { params: Promise<{ id: string }> }) {
  const found = await loadEditionShare((await params).id);
  if (!found) return editionShareImage({ name: "Every manga edition, kept exactly.", facts: "", evidence: "Find yours on RAR Index", book: null });
  const { edition, sales } = found;
  const book = edition.cover_verification_status === "verified" ? await shareCover(edition.cover_image_url, 700) : null;
  return editionShareImage({
    name: editionSearchName(edition), book,
    facts: [edition.publisher ? publisherDisplayName(edition.publisher) : null, edition.language ? `${edition.language} edition` : null].filter(Boolean).join(" · "),
    evidence: sales ? `${sales} verified ${sales === 1 ? "sale" : "sales"}, linked to the source` : "Add it to your shelf",
  });
}
