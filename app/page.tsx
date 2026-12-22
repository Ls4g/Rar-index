import type { Metadata } from "next";
import ConceptExperience from "@/components/ConceptExperience";

export const metadata: Metadata = { alternates: { canonical: "/" } };

export const dynamic = "force-dynamic";

export default function HomePage() {
  return <ConceptExperience />;
}
