import type { Metadata } from "next";
import { Markdown } from "@/components/markdown";
import { changelog } from "@/lib/content";
import { GITHUB, NPM } from "@/lib/site";

export const metadata: Metadata = {
  title: "Changelog",
  description: "Every Voice SDK release and what changed, from the package's CHANGELOG.md.",
  alternates: { canonical: "/changelog" },
};

export default function Changelog() {
  const releases = changelog();
  return (
    <div className="page wrap">
      <div className="prose">
        <h1>Changelog</h1>
        <p className="muted" style={{ fontSize: "1.15rem" }}>
          {releases.length} releases so far. Install the latest with <code>npm i @agentico-ai/voice-sdk@beta</code>, or see it on <a href={NPM}>npm</a>.
        </p>
      </div>
      <div>
        {releases.map((r) => (
          <section className="release" key={r.slug} id={r.slug} aria-labelledby={`${r.slug}-h`}>
            <h2 id={`${r.slug}-h`}>
              <a href={`#${r.slug}`} style={{ textDecoration: "none" }}>
                {r.version}
              </a>
            </h2>
            <Markdown source={r.markdown} />
          </section>
        ))}
      </div>
      <p className="source">
        Built from <a href={`${GITHUB}/blob/main/packages/voice-sdk/CHANGELOG.md`}>packages/voice-sdk/CHANGELOG.md</a> when the site is deployed.
      </p>
    </div>
  );
}
