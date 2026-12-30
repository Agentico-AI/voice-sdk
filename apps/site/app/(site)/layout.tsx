import Link from "next/link";
import type { ReactNode } from "react";
import { SiteNav, ThemeToggle } from "@/components/client";
import { SiteFooter } from "@/components/footer";
import { GitHubIcon, Mark } from "@/components/icons";
import { packageVersion } from "@/lib/content";
import { GITHUB } from "@/lib/site";

export default function SiteLayout({ children }: { children: ReactNode }) {
  const version = packageVersion();
  return (
    <>
      <a className="skip" href="#main">
        Skip to content
      </a>
      <header className="site-head">
        <div className="wrap">
          <Link href="/" className="brand" aria-label={`Voice SDK home, version ${version}`}>
            <Mark />
            Voice SDK
            <span className="ver" aria-hidden="true">{version}</span>
          </Link>
          <SiteNav />
          <a className="icon-btn" href={GITHUB} aria-label="Voice SDK on GitHub" rel="noopener">
            <GitHubIcon />
          </a>
          <ThemeToggle />
        </div>
      </header>
      <main id="main">{children}</main>
      <SiteFooter />
    </>
  );
}
