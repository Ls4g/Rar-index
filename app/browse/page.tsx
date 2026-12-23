import type { Metadata } from "next";
import BrowseEditions, { type BrowseEdition } from "@/components/BrowseEditions";
import PublicHeader from "@/components/PublicHeader";
import { supabase } from "@/lib/supabase";
import "@/app/public-redesign.css";

export const metadata: Metadata = {
  title: "Browse manga editions, covers and sale prices | RAR Index",
  description: "Search English and Japanese manga by series, volume or ISBN. Every edition is kept separate, with sale prices linked to the original listings where RAR has them.",
  alternates: { canonical: "/browse" },
};

export const dynamic = "force-dynamic";

export default async function BrowsePage() {
  // Browse lists publications only -- a print-run record (e.g. a proven
  // first printing) is never a separate destination; its evidence already
  // rolls up into its publication via publication_print_readiness, and
  // visiting its own /edition/{id} just redirects here anyway.
  // Read the whole catalogue in pages. A single .limit(500) silently dropped
  // the oldest records once the catalogue passed 500 -- which were the first
  // VIZ One Piece, Naruto and Dragon Ball volumes, so those shelves started
  // part-way through with no English Vol. 1.
  const readEditions = async () => {
    const rows: Record<string, unknown>[] = [];
    for (let from = 0; from < 20_000; from += 1000) {
      const { data: page, error: pageError } = await supabase
        .from("manga_editions")
        .select("id,title,series,volume_number,publisher,language,isbn_13,edition_statement,format,release_date,collectible_type,cover_image_url,cover_verification_status,created_at,issue_year,issue_number_label,cumulative_issue_no,madb_id")
        .eq("is_verified", true)
        .eq("record_kind", "publication")
        .or("collectible_type.eq.zasshi,isbn_13.not.is.null")
        .not("publisher", "is", null)
        .order("created_at", { ascending: false })
        .order("id", { ascending: true })
        .range(from, from + 999);
      if (pageError) return { data: null, error: pageError };
      rows.push(...(page ?? []));
      if ((page ?? []).length < 1000) break;
    }
    return { data: rows, error: null };
  };
  const [{ data, error }, { data: readinessRows }] = await Promise.all([
    readEditions(),
    supabase
      .from("publication_print_readiness")
      .select("publication_id,first_print_proven_sale_count,known_later_print_sale_count,printing_not_identified_sale_count,total_verified_sale_count,has_first_print_evidence"),
  ]);
  const readinessById = new Map((readinessRows ?? []).map((row) => [row.publication_id, row]));
  const editions = (data ?? []).map((edition) => {
    const readiness = readinessById.get(edition.id as string);
    return {
      ...edition,
      verified_sale_count: readiness?.total_verified_sale_count ?? 0,
      firstPrintProvenCount: readiness?.first_print_proven_sale_count ?? 0,
      laterPrintingCount: (readiness?.known_later_print_sale_count ?? 0) + (readiness?.printing_not_identified_sale_count ?? 0),
      hasFirstPrintEvidence: readiness?.has_first_print_evidence ?? false,
    };
  }) as BrowseEdition[];

  return (
    <main className="public-page browse-redesign">
      <PublicHeader />
      <section className="browse-hero">
        <div>
          <p className="eyebrow">The catalogue</p>
          <h1>Browse every publication we track.</h1>
          <p>Each record identifies one physical publication: a manga volume by ISBN, or a magazine by its exact year and issue number. Open one to see its evidence and what real copies sold for.</p>
        </div>
        <div className="queue-total"><strong>{editions.length}</strong><span>publications in the catalogue</span></div>
      </section>
      <section className="browse-content">
        {error ? <p className="status-message">The catalogue could not be loaded. Please try again shortly.</p> : <BrowseEditions editions={editions} />}
      </section>
    </main>
  );
}
