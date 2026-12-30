import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Markdown } from "@/components/markdown";
import { allDocs, summary } from "@/lib/content";
import { GITHUB, pageMeta } from "@/lib/site";

export const dynamicParams = false;

export function generateStaticParams() {
  return allDocs().map((d) => ({ slug: d.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const doc = allDocs().find((d) => d.slug === slug);
  if (!doc) return {};
  const m = pageMeta(doc.title, summary(doc.markdown) || `${doc.title}, from the Voice SDK docs.`, `/docs/${slug}`);
  // This page has its own generated image (opengraph-image.tsx), so leave images to it.
  const { images: _og, ...openGraph } = m.openGraph;
  const { images: _tw, ...twitter } = m.twitter;
  return { ...m, openGraph, twitter };
}

export default async function DocPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const docs = allDocs();
  const i = docs.findIndex((d) => d.slug === slug);
  const doc = docs[i];
  if (!doc) notFound();
  const prev = docs[i - 1];
  const next = docs[i + 1];
  return (
    <article>
      <div className="prose">
        <h1>{doc.title}</h1>
      </div>
      <Markdown source={doc.markdown} />
      <nav className="pager" aria-label="More docs">
        {prev ? (
          <Link href={`/docs/${prev.slug}`}>
            <small>Previous</small>
            {prev.title}
          </Link>
        ) : (
          <span />
        )}
        {next ? (
          <Link className="next" href={`/docs/${next.slug}`}>
            <small>Next</small>
            {next.title}
          </Link>
        ) : (
          <span />
        )}
      </nav>
      <p className="source">
        Built from <a href={`${GITHUB}/blob/main/${doc.source}`}>{doc.source}</a>. Spot a mistake? <a href={`${GITHUB}/edit/main/${doc.source}`}>Suggest a fix</a>.
      </p>
    </article>
  );
}
