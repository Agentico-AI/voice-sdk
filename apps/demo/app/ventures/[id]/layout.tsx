import type { ReactNode } from "react";
import { PARTS, VENTURE } from "@/lib/venture";
import { Rail } from "./rail";
import { VoiceDock } from "./voice-dock";

export default function VentureLayout({ children }: { children: ReactNode }) {
  return (
    <div className="wrap">
      <nav aria-label="Breadcrumb" className="crumbs">
        <a href="/ventures">Ventures</a>
        <span aria-hidden="true">/</span>
        <h1>{VENTURE.name}</h1>
        <span className="stage">{VENTURE.stage}</span>
      </nav>
      <p className="one-line">{VENTURE.oneLine}</p>
      <hr />
      <div className="layout">
        <Rail parts={PARTS} ventureId={VENTURE.id} />
        <main>{children}</main>
      </div>
      <VoiceDock />
    </div>
  );
}
