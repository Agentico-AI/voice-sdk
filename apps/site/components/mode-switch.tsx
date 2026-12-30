"use client";

import { useId } from "react";
import type { Mode, ServerState } from "@/lib/voice-mode";

/** Local (free, in the browser) or Best accuracy (the server's "private" preset). */
export function ModeSwitch({ mode, setMode, server, notice, compact }: { mode: Mode; setMode: (m: Mode) => void; server: ServerState; notice?: string; compact?: boolean }) {
  const name = useId();
  const off = server !== "ready";
  return (
    <div className="talk" data-voice="off">
      <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
        <legend className={compact ? "sr-only" : "lbl"} style={compact ? undefined : { fontWeight: 600, fontSize: "0.9rem", marginBottom: 8 }}>
          Speech and planning
        </legend>
        <div className="mode">
          <label>
            <input type="radio" name={name} value="local" checked={mode === "local"} onChange={() => setMode("local")} />
            <span className="t">Local</span>
            <span className="d">Free. Speech stays in your browser.</span>
          </label>
          <label>
            <input type="radio" name={name} value="accuracy" checked={mode === "accuracy"} disabled={off} onChange={() => setMode("accuracy")} aria-describedby={off ? `${name}-off` : undefined} />
            <span className="t">Best accuracy</span>
            <span className="d">Our server, zero data retention.</span>
          </label>
        </div>
      </fieldset>
      {notice ? (
        <p className="note warn" role="status">
          {notice}
        </p>
      ) : off ? (
        <p className="note" id={`${name}-off`}>
          {server === "checking" ? "Checking the server..." : "Best accuracy is switched off on this server for now. Local mode does everything here for free."}
        </p>
      ) : mode === "accuracy" ? (
        <p className="note">Up to 10 commands a minute and 50 a day. What you say and the controls on screen go through our server with zero data retention, and nothing is kept. Use made-up details.</p>
      ) : (
        <p className="note">The first time you talk, your browser downloads a 26 MB speech model once.</p>
      )}
    </div>
  );
}

/** Bars that move while the mic is open. Still, and only decoration, with reduced motion. */
export function Wave({ active, bars = 18 }: { active: boolean; bars?: number }) {
  return (
    <span className="wave" data-active={active} aria-hidden="true">
      {Array.from({ length: bars }, (_, i) => {
        const peak = 35 + Math.round(60 * Math.abs(Math.sin(i * 1.7 + 0.6)));
        return <span key={i} style={{ ["--i" as string]: i, ["--peak" as string]: `${peak}%`, ["--h" as string]: `${18 + (i % 4) * 8}%` }} />;
      })}
    </span>
  );
}

export const STATE_LABEL: Record<string, string> = {
  idle: "Ready",
  listening: "Listening",
  hearing: "Hearing you",
  transcribing: "Turning speech into text",
  thinking: "Working it out",
  confirming: "Waiting for your OK",
  acting: "Doing it",
  speaking: "Talking",
};
