"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import type { PARTS } from "@/lib/venture";

export function Rail({ parts, ventureId }: { parts: typeof PARTS; ventureId: string }) {
  const path = usePathname();
  const [filter, setFilter] = useState<"all" | "test">("all");
  const shown = parts.filter((p) => filter === "all" || p.test);
  const group = (g: "rocket" | "site", title: string) => {
    const items = shown.filter((p) => p.group === g);
    const done = parts.filter((p) => p.group === g && p.status === "done").length;
    return (
      <>
        <div className="group">
          <span>{title}</span>
          <span>
            {done}/{parts.filter((p) => p.group === g).length}
          </span>
        </div>
        {items.map((p) => {
          const href = `/ventures/${ventureId}/${p.slug}`;
          return (
            <Link key={p.slug} href={href} className="part" aria-current={path === href ? "page" : undefined}>
              <span className={`icon ${p.status}`} aria-hidden="true" />
              <span>
                <span className="t">{p.title}</span>
                {p.test ? <span className="badge">TEST</span> : null}
                <span className="s">{p.sub}</span>
              </span>
            </Link>
          );
        })}
      </>
    );
  };
  return (
    <nav aria-label="Launch sequence" className="rail">
      <div className="rail-head">
        <span>LAUNCH SEQUENCE</span>
        <span>4/12</span>
      </div>
      <div className="filters" role="tablist" aria-label="Show">
        <button role="tab" aria-selected={filter === "all"} onClick={() => setFilter("all")}>
          All
        </button>
        <button role="tab" aria-selected={filter === "test"} onClick={() => setFilter("test")}>
          Test flight
        </button>
      </div>
      {group("rocket", "The rocket")}
      {group("site", "The launch site")}
    </nav>
  );
}
