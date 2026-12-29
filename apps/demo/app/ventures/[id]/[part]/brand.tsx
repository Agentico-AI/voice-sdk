"use client";

import * as Slider from "@radix-ui/react-slider";
import { useId, useState } from "react";

// The same controls as Launcha's Brand page: a Radix slider (keyboard driven), a controlled
// "Steer it" input and a Generate button whose text changes. No voice annotations anywhere.

const LEVELS = ["safe", "balanced", "wild"] as const;
type Creativity = (typeof LEVELS)[number];
const LABEL: Record<Creativity, string> = { safe: "Safe", balanced: "Balanced", wild: "Wild" };
const PALETTES: Record<Creativity, string[][]> = {
  safe: [["#0b3d5c", "#f4efe6", "#2f7f9e"], ["#123", "#e9e4da", "#5a7"], ["#1d3557", "#f1faee", "#457b9d"]],
  balanced: [["#ff6b35", "#004e89", "#f7f7f2"], ["#2ec4b6", "#011627", "#ff9f1c"], ["#e63946", "#f1faee", "#1d3557"]],
  wild: [["#ff0054", "#000000", "#ffbd00"], ["#d00000", "#111111", "#ffba08"], ["#ff006e", "#0a0a0a", "#fb5607"]],
};

type Concept = { name: string; tagline: string; colours: string[] };

function makeConcepts(creativity: Creativity, steer: string): Concept[] {
  const words = steer.split(/[,\s]+/).filter(Boolean);
  const names = creativity === "wild" ? ["Gull Force", "Updraft Riot", "Salt Jam"] : creativity === "safe" ? ["Harbour Kite Co", "Harbour Classic", "Kite & Co"] : ["Harbour Lift", "Gull Line", "Seabreeze Kites"];
  return names.map((name, i) => ({ name, tagline: words.length ? `${name}: ${words.join(" ")}` : `${name}: made for the weekend`, colours: PALETTES[creativity][i]! }));
}

export function BrandPage() {
  const uid = useId();
  const [creativity, setCreativity] = useState<Creativity>("balanced");
  const [direction, setDirection] = useState("");
  const [concepts, setConcepts] = useState<Concept[]>([]);
  const [deleted, setDeleted] = useState(false);
  const level = LEVELS.indexOf(creativity);

  return (
    <>
      <h2>Brand</h2>
      <p className="status">To do · Nothing uploaded yet · Builds the livery</p>

      <section className="card">
        <h3>Brand assets</h3>
        <div className="row">
          <button className="btn primary" type="button">+ Upload brand files</button>
          <button className="btn" type="button">Pick colours</button>
          <button className="btn" type="button">Make logos</button>
        </div>
      </section>

      <section className="card" data-testid="concept-studio">
        <h3>Brand concepts</h3>
        <div className="studio">
          <div className="field">
            <div className="row" style={{ justifyContent: "space-between" }}>
              <span id={`${uid}-creativity`} className="lbl">Creativity</span>
              <span className="muted" data-testid="creativity-value">{LABEL[creativity]}</span>
            </div>
            <Slider.Root className="slider-root" min={0} max={LEVELS.length - 1} step={1} value={[level]} onValueChange={(v) => setCreativity(LEVELS[v[0] ?? 1]!)} aria-labelledby={`${uid}-creativity`} data-testid="creativity">
              <Slider.Track className="slider-track">
                <Slider.Range className="slider-range" />
              </Slider.Track>
              <Slider.Thumb className="slider-thumb" aria-label="Creativity" aria-valuetext={LABEL[creativity]} />
            </Slider.Root>
            <div className="ticks" aria-hidden="true">
              {LEVELS.map((l) => (
                <span key={l}>{LABEL[l]}</span>
              ))}
            </div>
          </div>
          <div className="field">
            <label htmlFor={`${uid}-direction`}>
              Steer it <span className="muted">(optional)</span>
            </label>
            <input id={`${uid}-direction`} className="text" value={direction} onChange={(e) => setDirection(e.target.value)} placeholder="Earthy and calm, no green" data-testid="concept-direction" />
          </div>
          <button type="button" className="btn primary" data-testid="concept-generate" onClick={() => setConcepts(makeConcepts(creativity, direction.trim()))}>
            {concepts.length ? "Generate three more" : "Generate concepts"}
          </button>
        </div>
        {concepts.length === 0 ? (
          <p className="muted" data-testid="concepts-empty">No concepts yet.</p>
        ) : (
          <div className="concepts" data-testid="concepts" data-creativity={creativity} data-steer={direction.trim()}>
            {concepts.map((c) => (
              <article className="concept" key={c.name}>
                <strong>{c.name}</strong>
                <div className="muted">{c.tagline}</div>
                <div className="swatches" aria-hidden="true">
                  {c.colours.map((col) => (
                    <span key={col} style={{ background: col }} />
                  ))}
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      <section className="card">
        <h3>Logos</h3>
        <div className="row">
          <button className="btn" type="button" disabled>Generate 5 logos</button>
          <span className="muted">Generate brand concepts first</span>
        </div>
      </section>

      <section className="card">
        <h3>Danger zone</h3>
        {deleted ? (
          <p role="status" data-testid="deleted">Venture deleted (not really, it is a demo).</p>
        ) : (
          <button className="btn danger" type="button" onClick={() => setDeleted(true)}>Delete venture</button>
        )}
      </section>
    </>
  );
}
