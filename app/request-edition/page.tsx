import type { Metadata } from "next";
import EditionRequestForm from "@/components/EditionRequestForm";
import PublicHeader from "@/components/PublicHeader";

export const metadata: Metadata = {
  title: "Request a manga edition | RAR Index",
  description: "Can't find your manga? Tell RAR which edition you own and it can be checked and added to the catalogue.",
  alternates: { canonical: "/request-edition" },
};

export default function RequestEditionPage() {
  return <main className="public-page">
    <PublicHeader />
    <section className="tool-hero">
      <p className="eyebrow">Missing something?</p>
      <h1>Ask us to add a manga.</h1>
      <p>Spotted one we don&apos;t have? Send it over with the best source you can find. We research every request before it goes in the catalogue — nothing is added on someone&apos;s word alone.</p>
    </section>
    <section className="tool-content"><EditionRequestForm /></section>
  </main>;
}
