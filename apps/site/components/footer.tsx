import Link from "next/link";
import { AGENTICO, GITHUB, NPM } from "@/lib/site";

export function SiteFooter() {
  return (
    <footer className="site-foot">
      <div className="wrap">
        <div>
          <p>
            Created by Rob Lineker, Director. Built by{" "}
            <a href={AGENTICO} rel="noopener">
              Agentico
            </a>
            .
          </p>
          <p>
            Voice SDK is open source under the <Link href="/licence">MIT licence</Link>.
          </p>
        </div>
        <nav aria-label="Footer">
          <Link href="/docs">Docs</Link>
          <Link href="/install">Install</Link>
          <Link href="/security">Security and privacy</Link>
          <Link href="/changelog">Changelog</Link>
          <Link href="/demo">Demo app</Link>
          <a href={GITHUB} rel="noopener">GitHub</a>
          <a href={NPM} rel="noopener">npm</a>
          <Link href="/licence">Licence</Link>
        </nav>
      </div>
    </footer>
  );
}
