import { allDocs } from "@/lib/content";
import { OG_SIZE, ogCard } from "@/lib/og";

export const alt = "Voice SDK docs";
export const size = OG_SIZE;
export const contentType = "image/png";

export function generateStaticParams() {
  return allDocs().map((d) => ({ slug: d.slug }));
}

export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const doc = allDocs().find((d) => d.slug === slug);
  return ogCard(doc?.title ?? "Docs", "Voice SDK docs");
}
