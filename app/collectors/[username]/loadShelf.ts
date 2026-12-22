import { cache } from "react";
import type { DemoBookEdition, DemoSeriesBook, DemoWallRun } from "@/app/design-concept/collector/DemoBookShelf";
import { collectorAvatarUrl } from "@/lib/collectorAvatar";
import { allowedGalleryTheme, collectionNumberLabel } from "@/lib/collectorGalleryTheme";
import { collectorMarketGuide, type CollectorMarketSale } from "@/lib/collectorMarketGuide";
import { publisherFamilyKey } from "@/lib/liveListings";
import { volumeSortValue } from "@/lib/seriesCompletion";
import { supabase } from "@/lib/supabase";
import { normalizeUsername } from "@/lib/username";

export type ShelfEdition = {
  id: string;
  title: string | null;
  series: string | null;
  volume_number: string | null;
  language: string | null;
  publisher: string | null;
  edition_statement: string | null;
  printing_number: number | null;
  variant_name: string | null;
  cover_image_url: string | null;
  cover_verification_status: string | null;
};

// A published shelf carries no money at all. public_shelf_editions exposes a
// handle and an edition id and nothing else -- no purchase price, date, note
// or quantity ever reaches this page, because those columns are not in the
// view. Anyone arriving here sees what someone owns, never what they paid.
export const loadShelf = cache(async function loadShelf(username: string) {
  const key = normalizeUsername(username);
  // Asked together wherever one answer does not depend on another: this page
  // is what people open from a shared link, so it should not make them wait.
  const [{ data: rows }, { data: profile }] = await Promise.all([
    supabase.from("public_shelf_editions").select("username,edition_id").eq("username_key", key),
    supabase.from("collector_profiles")
      .select("user_id,comments_enabled,avatar_updated_at,bio,collection_number").eq("username_key", key).eq("shelf_is_public", true).maybeSingle(),
  ]);
  const shelf = (rows ?? []) as Array<{ username: string; edition_id: string }>;
  if (!shelf.length) return null;

  const editionIds = [...new Set(shelf.map((row) => row.edition_id))];
  const owner = profile?.user_id as string | undefined;
  const nothing = { data: null };
  const [{ data: layout }, { data: premiumAccess }, { data: unlocks }, { data: editionData }, { data: printRunsData }] = await Promise.all([
    owner ? supabase.from("collector_gallery_layouts")
      .select("edition_ids,title,caption,edition_comments,gallery_theme,show_premium_badge,show_missing_volumes").eq("user_id", owner).maybeSingle() : nothing,
    owner ? supabase.from("collector_premium_access").select("user_id").eq("user_id", owner).maybeSingle() : nothing,
    owner ? supabase.from("collector_cabinet_unlocks").select("theme").eq("user_id", owner) : nothing,
    supabase.from("manga_editions")
      .select("id,title,series,volume_number,language,publisher,edition_statement,printing_number,variant_name,cover_image_url,cover_verification_status")
      .in("id", editionIds),
    supabase.from("manga_editions").select("id,printing_of_edition_id").in("printing_of_edition_id", editionIds),
  ]);
  const hasPremiumPreview = Boolean(premiumAccess?.user_id);

  const editions = (editionData ?? []) as ShelfEdition[];
  const seriesNames = [...new Set(editions.map((edition) => edition.series).filter((value): value is string => Boolean(value)))];
  const catalogueData: Array<{ series: string | null; language: string | null; volume_number: string | null; publisher: string | null; edition_statement: string | null }> = [];
  const readCatalogue = async () => { for (let offset = 0; seriesNames.length; offset += 1000) {
    const { data, error } = await supabase.from("manga_editions")
      .select("series,language,volume_number,publisher,edition_statement").eq("is_verified", true).eq("record_kind", "publication")
      .in("series", seriesNames).order("id").range(offset, offset + 999);
    if (error) break;
    catalogueData.push(...(data ?? []));
    if (!data || data.length < 1000) break;
  } };
  const printRuns = (printRunsData ?? []) as Array<{ id: string; printing_of_edition_id: string }>;
  const familyIds = [...editionIds, ...printRuns.map((run) => run.id)];
  const sales: Array<CollectorMarketSale & { edition_id: string }> = [];
  const readSales = async () => { for (let offset = 0; familyIds.length; offset += 1000) {
    const { data, error } = await supabase.from("price_observations")
      .select("edition_id,sale_status,match_status,source_listing_url,sold_date,sale_price,currency,grading_company,grade_label,grading_reviewed_at,listing_title,print_classification,printing_proof_url,known_printing_number")
      .in("edition_id", familyIds).eq("sale_status", "confirmed").eq("match_status", "verified_match")
      .not("source_listing_url", "is", null).order("sold_date").range(offset, offset + 999);
    if (error) break;
    sales.push(...(data ?? []) as Array<CollectorMarketSale & { edition_id: string }>);
    if (!data || data.length < 1000) break;
  } };
  await Promise.all([readCatalogue(), readSales()]);
  const childIds = new Map<string, string[]>();
  for (const run of printRuns) childIds.set(run.printing_of_edition_id, [...(childIds.get(run.printing_of_edition_id) ?? []), run.id]);
  const ownedBySeries = new Map<string, ShelfEdition[]>();
  for (const edition of editions) {
    const key = `${edition.series || edition.title || edition.id}::${edition.language || ""}`;
    ownedBySeries.set(key, [...(ownedBySeries.get(key) ?? []), edition]);
  }
  const books: DemoSeriesBook[] = [...ownedBySeries].map(([key, owned]) => {
    const sorted = [...owned].sort((a, b) => (volumeSortValue(a.volume_number) ?? 9999) - (volumeSortValue(b.volume_number) ?? 9999) || a.id.localeCompare(b.id));
    const representative = sorted.find((edition) => edition.cover_verification_status === "verified" && edition.cover_image_url) ?? sorted[0];
    const toBookEdition = (edition: ShelfEdition): DemoBookEdition => {
      const ids = new Set([edition.id, ...(childIds.get(edition.id) ?? [])]);
      return {
        id: edition.id, title: edition.title, series: edition.series, volumeNumber: edition.volume_number,
        language: edition.language, publisher: edition.publisher, coverUrl: edition.cover_image_url,
        coverStatus: edition.cover_verification_status,
        marketGuide: collectorMarketGuide(sales.filter((sale) => ids.has(sale.edition_id))),
      };
    };
    const catalogued = new Set(catalogueData.filter((row) => row.series === representative.series && row.language === representative.language)
      .map((row) => row.volume_number?.trim()).filter(Boolean));
    const ownedVolumes = new Set(sorted.map((edition) => edition.volume_number?.trim() || edition.id));
    return {
      key, name: representative.series || representative.title || "Manga series", language: representative.language,
      representative: toBookEdition(representative), owned: sorted.map(toBookEdition),
      ownedVolumeCount: ownedVolumes.size,
      cataloguedVolumes: Math.max(ownedVolumes.size, catalogued.size),
    };
  }).sort((a, b) => b.owned.length - a.owned.length || a.name.localeCompare(b.name));

  const galleryEligible = new Map(books.flatMap((book) => book.owned)
    .filter((edition) => edition.coverStatus === "verified" && edition.coverUrl)
    .map((edition) => [edition.id, edition]));
  const initialIds = [...galleryEligible.values()].sort((a, b) => (a.series ?? "").localeCompare(b.series ?? "") ||
    (volumeSortValue(a.volumeNumber) ?? 9999) - (volumeSortValue(b.volumeNumber) ?? 9999) || a.id.localeCompare(b.id)).map((edition) => edition.id);
  const chosenIds: string[] = layout?.edition_ids ?? initialIds.slice(0, 16);
  const pickedEditions = chosenIds.flatMap((id) => galleryEligible.has(id) ? [galleryEligible.get(id)!] : []).slice(0, 16);

  // Series runs on the Wall. Volumes only count as one run when they are the
  // same exact edition (series, language, publisher family and edition
  // statement), so a VIZ single and a 3-in-1 omnibus never share a bay.
  const editionById = new Map(editions.map((edition) => [edition.id, edition]));
  const runKey = (row: { series: string | null; language: string | null; publisher: string | null; edition_statement: string | null }) =>
    row.series ? [row.series.trim().toLowerCase(), (row.language ?? "").toLowerCase(), publisherFamilyKey(row.publisher) ?? "", (row.edition_statement ?? "").trim().toLowerCase()].join("::") : null;
  const wallByRun = new Map<string, DemoBookEdition[]>();
  for (const item of pickedEditions) {
    const key = editionById.has(item.id) ? runKey(editionById.get(item.id)!) : null;
    if (key) wallByRun.set(key, [...(wallByRun.get(key) ?? []), item]);
  }
  const showMissing = layout?.show_missing_volumes ?? true;
  const runs = new Map<string, DemoWallRun>();
  for (const [key, members] of wallByRun) {
    if (members.length < 2) continue;
    // Every volume of this edition on the public shelf counts as owned, even
    // one the collector has not put on the wall: it must never show as a gap.
    const memberIds = new Set(members.map((item) => item.id));
    const shelfVolumes = editions.filter((edition) => runKey(edition) === key);
    const ownedVolumes = shelfVolumes.map((edition) => edition.volume_number?.trim()).filter((value): value is string => Boolean(value));
    const extras = shelfVolumes.filter((edition) => !memberIds.has(edition.id) && edition.volume_number?.trim()).map((edition) => ({
      volume: edition.volume_number!.trim(),
      coverUrl: edition.cover_verification_status === "verified" ? edition.cover_image_url : null,
      title: edition.title,
    }));
    const catalogued = new Set(catalogueData.filter((row) => runKey(row) === key).map((row) => row.volume_number?.trim()).filter((value): value is string => Boolean(value)));
    for (const volume of ownedVolumes) catalogued.add(volume);
    const byVolume = (a: string, b: string) => (volumeSortValue(a) ?? 9999) - (volumeSortValue(b) ?? 9999) || a.localeCompare(b);
    // A very long series would turn one stack into a blur of outlines, so past
    // 30 catalogued volumes the stack shows only what the collector owns.
    const slots = showMissing && catalogued.size <= 30 ? [...catalogued].sort(byVolume) : [...new Set(ownedVolumes)].sort(byVolume);
    const first = editionById.get(members[0].id)!;
    runs.set(key, {
      key, name: first.series ?? members[0].series ?? "Series",
      editionLine: [first.publisher, first.edition_statement, first.language].filter(Boolean).join(" · "),
      slots, catalogued: catalogued.size, owned: new Set(ownedVolumes).size, extras,
    });
  }
  const wallEditions = pickedEditions.map((item) => {
    const key = editionById.has(item.id) ? runKey(editionById.get(item.id)!) : null;
    const run = key ? runs.get(key) : undefined;
    return run ? { ...item, run } : item;
  });

  const galleryComments = Object.fromEntries(Object.entries(layout?.edition_comments ?? {})
    .filter(([id, body]) => wallEditions.some((edition) => edition.id === id) && typeof body === "string")) as Record<string, string>;
  return { displayName: shelf[0].username, collectionNumber: collectionNumberLabel(profile?.collection_number), profileUserId: profile?.user_id ?? "", avatarUrl: profile?.user_id ? collectorAvatarUrl(profile.user_id, profile.avatar_updated_at) : null, bio: profile?.bio?.trim() || null, commentsEnabled: profile?.comments_enabled ?? false, editions, books, wallEditions, galleryTitle: layout?.title ?? "", galleryCaption: layout?.caption ?? "", galleryComments,
    galleryTheme: allowedGalleryTheme(layout?.gallery_theme, hasPremiumPreview, (unlocks ?? []).map((row) => row.theme as string)),
    showPremiumBadge: hasPremiumPreview && Boolean(layout?.show_premium_badge) };
});
