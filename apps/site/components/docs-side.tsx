"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export function DocsSide({ groups }: { groups: { title: string; items: { href: string; label: string }[] }[] }) {
  const path = usePathname();
  return (
    <nav className="side" aria-label="Docs">
      {groups.map((g) => (
        <div key={g.title}>
          <h2>{g.title}</h2>
          <ul>
            {g.items.map((i) => (
              <li key={i.href}>
                <Link href={i.href} aria-current={path === i.href ? "page" : undefined}>
                  {i.label}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </nav>
  );
}
