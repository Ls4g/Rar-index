import { cabinetShareImage, shareCover, SHARE_SIZE, type ShareCase } from "@/lib/shareImage";
import { supabase } from "@/lib/supabase";

export const alt = "RAR Index: a manga collection displayed in a wooden cabinet";
export const size = SHARE_SIZE;
export const contentType = "image/jpeg";
export const dynamic = "force-dynamic";

// The picture for the homepage and every page without its own.
export default async function Image() {
  const { data } = await supabase.from("manga_editions").select("series,volume_number,cover_image_url")
    .in("series", ["One Piece", "Dragon Ball", "Naruto"]).in("volume_number", ["1", "2", "3", "4", "5"]).eq("language", "English").ilike("publisher", "%viz%")
    .eq("is_verified", true).eq("record_kind", "publication").eq("cover_verification_status", "verified").order("volume_number").order("id");
  const shelf = async (series: string, count: number): Promise<ShareCase> => {
    const volumes = new Map((data ?? []).filter((row) => row.series === series).reverse().map((row) => [row.volume_number, row.cover_image_url as string | null]));
    const books = await Promise.all(["1", "2", "3", "4", "5"].slice(0, count).map((volume) => shareCover(volumes.get(volume))));
    return { books: books.filter((book) => book !== null), name: series };
  };
  const [main, left, right] = await Promise.all([shelf("One Piece", 5), shelf("Dragon Ball", 1), shelf("Naruto", 1)]);
  return cabinetShareImage({ theme: "walnut", heading: "All your manga. One shelf.", side: "RAR INDEX", cases: { main, left, right } });
}
