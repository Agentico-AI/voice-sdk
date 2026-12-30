import { renderMarkdown } from "@/lib/content";
import { CodeCopy } from "./client";

/** Markdown from the repo, rendered to HTML at build time. The sources are our own files. */
export function Markdown({ source, className = "prose" }: { source: string; className?: string }) {
  return (
    <>
      <div className={className} dangerouslySetInnerHTML={{ __html: renderMarkdown(source) }} />
      <CodeCopy />
    </>
  );
}
