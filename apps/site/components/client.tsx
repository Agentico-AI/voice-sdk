"use client";

import { usePathname } from "next/navigation";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Copy, Menu, Moon, Sun } from "./icons";
import { NAV } from "@/lib/site";

/** Dark is the default. The choice is kept in localStorage and applied before paint by the layout. */
export function ThemeToggle() {
  const [light, setLight] = useState(false);
  useEffect(() => setLight(document.documentElement.dataset.theme === "light"), []);
  const flip = () => {
    const next = !light;
    setLight(next);
    if (next) document.documentElement.dataset.theme = "light";
    else delete document.documentElement.dataset.theme;
    try {
      localStorage.setItem("theme", next ? "light" : "dark");
    } catch {}
  };
  return (
    <button type="button" className="icon-btn" onClick={flip} aria-label={light ? "Switch to dark mode" : "Switch to light mode"} data-voice="off">
      {light ? <Moon /> : <Sun />}
    </button>
  );
}

export function SiteNav() {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [path]);
  return (
    <>
      <button type="button" className="icon-btn menu-toggle" aria-expanded={open} aria-controls="site-nav" aria-label="Menu" onClick={() => setOpen((o) => !o)}>
        <Menu />
      </button>
      <nav id="site-nav" className="nav" aria-label="Main" data-open={open}>
        {NAV.map((n) => (
          <Link key={n.href} href={n.href} aria-current={path === n.href || path.startsWith(`${n.href}/`) ? "page" : undefined}>
            {n.label}
          </Link>
        ))}
      </nav>
    </>
  );
}

/** Copy one string, e.g. the install command. */
export function CopyText({ text, label = "Copy" }: { text: string; label?: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      className="btn small"
      aria-label={done ? "Copied" : `${label}: ${text}`}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setDone(true);
          setTimeout(() => setDone(false), 1600);
        } catch {}
      }}
    >
      <Copy /> {done ? "Copied" : label}
    </button>
  );
}

/** Adds a Copy button to every code block rendered from markdown on the page. */
export function CodeCopy() {
  useEffect(() => {
    const figures = Array.from(document.querySelectorAll<HTMLElement>("figure.code"));
    const added: HTMLButtonElement[] = [];
    for (const f of figures) {
      if (f.querySelector(".copy")) continue;
      const b = document.createElement("button");
      b.type = "button";
      b.className = "copy";
      b.textContent = "Copy";
      b.setAttribute("aria-label", `Copy ${f.dataset.lang ?? ""} code`);
      b.addEventListener("click", async () => {
        try {
          await navigator.clipboard.writeText(f.querySelector("code")?.textContent ?? "");
          b.textContent = "Copied";
          setTimeout(() => (b.textContent = "Copy"), 1600);
        } catch {}
      });
      f.append(b);
      added.push(b);
    }
    return () => added.forEach((b) => b.remove());
  }, []);
  return null;
}
