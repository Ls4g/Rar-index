import type { Metadata } from "next";
import PublicHeader from "@/components/PublicHeader";
import AniListImport from "@/components/AniListImport";
import "@/app/portfolio/anilist/anilist.css";

export const metadata: Metadata = {
  title: "Import your AniList list | RAR Index",
  description: "Bring your AniList manga list into RAR, then tick the exact editions you own.",
  alternates: { canonical: "/portfolio/anilist" },
  robots: { index: false },
};

export default function AniListImportPage() {
  return <main className="portfolio-page public-page anilist-import-page">
    <PublicHeader />
    <AniListImport />
  </main>;
}
