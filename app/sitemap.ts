import type { MetadataRoute } from "next";
import { readCompleteRows } from "@/lib/readCompleteRows";
import { SITE_URL } from "@/lib/site";
import { supabase } from "@/lib/supabase";

export const dynamic = "force-dynamic";

const PAGES = ["", "/browse", "/buy-manga", "/collectors", "/collection", "/identify", "/about", "/request-edition"];

// Every page a visitor can open: the main pages, each verified publication
// (print-run records only redirect to theirs) and shelves made public.
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [editions, shelves] = await Promise.all([
    readCompleteRows<{ id: string; updated_at: string | null }>("sitemap editions", (from, to) => supabase.from("manga_editions")
      .select("id,updated_at").eq("is_verified", true).eq("record_kind", "publication").order("id").range(from, to)),
    readCompleteRows<{ username: string }>("sitemap shelves", (from, to) => supabase.from("public_shelf_editions")
      .select("username").order("username").order("edition_id").range(from, to)),
  ]);
  return [
    ...PAGES.map((path) => ({ url: `${SITE_URL}${path}` })),
    ...editions.map((edition) => ({ url: `${SITE_URL}/edition/${edition.id}`, ...(edition.updated_at ? { lastModified: edition.updated_at } : {}) })),
    ...[...new Set(shelves.map((shelf) => shelf.username))].map((username) => ({ url: `${SITE_URL}/collectors/${encodeURIComponent(username)}` })),
  ];
}
