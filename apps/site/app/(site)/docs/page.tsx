import type { Metadata } from "next";
import Link from "next/link";
import { Markdown } from "@/components/markdown";
import { allDocs, readme, summary } from "@/lib/content";

export const metadata: Metadata = {
  title: "Docs",
  description: summary(readme().intro),
  alternates: { canonical: "/docs" },
};

export default function DocsIndex() {
  const { intro } = readme();
  return (
    <article>
      <div className="prose">
        <h1>Voice SDK docs</h1>
      </div>
      <Markdown source={intro} />
      <div className="prose">
        <h2 id="pages">Pages</h2>
        <ul>
          {allDocs().map((d) => (
            <li key={d.slug}>
              <Link href={`/docs/${d.slug}`}>{d.title}</Link>
            </li>
          ))}
        </ul>
      </div>
      <p className="source">These pages are built from the README and the docs folder in the repo every time the site is deployed.</p>
    </article>
  );
}
