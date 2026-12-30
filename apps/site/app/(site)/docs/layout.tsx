import type { ReactNode } from "react";
import { DocsSide } from "@/components/docs-side";
import { extraDocs, readme } from "@/lib/content";

export default function DocsLayout({ children }: { children: ReactNode }) {
  const groups = [
    { title: "Start", items: [{ href: "/docs", label: "Overview" }, { href: "/install", label: "Install and quickstart" }, { href: "/presets", label: "Presets and models" }] },
    { title: "README", items: readme().sections.map((s) => ({ href: `/docs/${s.slug}`, label: s.title })) },
    { title: "Guides", items: [...extraDocs().map((d) => ({ href: `/docs/${d.slug}`, label: d.title })), { href: "/changelog", label: "Changelog" }] },
  ];
  return (
    <div className="page wrap docs">
      <DocsSide groups={groups} />
      <div>{children}</div>
    </div>
  );
}
