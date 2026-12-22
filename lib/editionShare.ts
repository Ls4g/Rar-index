import { cache } from "react";
import { supabase } from "@/lib/supabase";
import type { SearchEdition } from "@/lib/editionSearchText";

/** What a search result or shared link needs to know about one publication. */
export const loadEditionShare = cache(async (id: string) => {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const fields = "id,title,series,volume_number,language,publisher,isbn_13,edition_statement,collectible_type,issue_number_label,issue_year,cover_image_url,cover_verification_status,printing_of_edition_id,is_verified";
  const { data: edition } = await supabase.from("manga_editions").select(fields).eq("id", id).maybeSingle();
  if (!edition || edition.printing_of_edition_id || !edition.is_verified) return null;
  const { data: printings } = await supabase.from("manga_editions").select("id").eq("printing_of_edition_id", id).eq("is_verified", true);
  const { data: sales } = await supabase.from("price_observations").select("print_classification")
    .in("edition_id", [id, ...(printings ?? []).map((row) => row.id as string)]).eq("sale_status", "confirmed").eq("match_status", "verified_match"); // the same test the edition page uses for "verified"
  return {
    edition: edition as SearchEdition & { cover_image_url: string | null; cover_verification_status: string | null },
    sales: sales?.length ?? 0,
    firstPrintSales: (sales ?? []).filter((sale) => sale.print_classification === "first_print_proven").length,
  };
});
