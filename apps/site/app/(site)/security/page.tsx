import type { Metadata } from "next";
import { pageMeta } from "@/lib/site";
import { notFound } from "next/navigation";
import { ReadmePage } from "@/components/readme-page";
import { extraDocs, splitSections, summary } from "@/lib/content";

const doc = () => extraDocs().find((d) => d.slug === "security-and-privacy");

export function generateMetadata(): Metadata {
  const d = doc();
  return pageMeta("Security and privacy", (d && summary(d.markdown)) || "How Voice SDK handles audio, what it can and can't touch, and where your data goes.", "/security");
}

export default function Security() {
  const d = doc();
  if (!d) notFound();
  const { intro, sections } = splitSections(d.markdown, d.source);
  return <ReadmePage title={d.title} lead={intro} sections={sections} source={d.source} />;
}
