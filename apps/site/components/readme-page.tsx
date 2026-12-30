import { Markdown } from "./markdown";
import type { Section } from "@/lib/content";
import { GITHUB } from "@/lib/site";

/** A page made of README sections, each kept as the README has it. */
export function ReadmePage({ title, lead, sections, source = "README.md" }: { title: string; lead?: string; sections: Pick<Section, "title" | "markdown">[]; source?: string }) {
  const md = sections.map((s) => `## ${s.title}\n\n${s.markdown}`).join("\n\n");
  return (
    <div className="page wrap">
      <article>
        <div className="prose">
          <h1>{title}</h1>
          {lead ? <p className="muted" style={{ fontSize: "1.15rem" }}>{lead}</p> : null}
        </div>
        <Markdown source={md} />
        <p className="source prose">
          Built from <a href={`${GITHUB}/blob/main/${source}`}>{source}</a> when the site is deployed, so it always matches the package.
        </p>
      </article>
    </div>
  );
}
