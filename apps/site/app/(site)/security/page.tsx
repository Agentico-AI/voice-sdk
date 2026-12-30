import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ReadmePage } from "@/components/readme-page";
import { extraDocs, splitSections, summary } from "@/lib/content";

const doc = () => extraDocs().find((d) => d.slug === "security-and-privacy");

export function generateMetadata(): Metadata {
  const d = doc();
  return { title: "Security and privacy", description: d ? summary(d.markdown) : undefined, alternates: { canonical: "/security" } };
}

export default function Security() {
  const d = doc();
  if (!d) notFound();
  const { intro, sections } = splitSections(d.markdown, d.source);
  return <ReadmePage title={d.title} lead={intro} sections={sections} source={d.source} />;
}
