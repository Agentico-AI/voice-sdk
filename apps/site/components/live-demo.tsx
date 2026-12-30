"use client";

import { useVoice } from "@agentico-ai/voice-sdk/react";
import { useId, useState } from "react";
import { Keyboard, Mic } from "./icons";
import { ModeSwitch, STATE_LABEL, Wave } from "./mode-switch";
import { useVoiceMode, type Mode } from "@/lib/voice-mode";
import type { VoiceOptions } from "@agentico-ai/voice-sdk/react";

const TRIES = [
  "Set the job type to hot water and then set urgency to today",
  "Type Sam Nguyen into customer name, tick after hours and click Generate quote",
  "Send the quote",
];

/** The home page's live demo: talk to (or type at) a small booking form and watch it fill in. */
export function LiveDemo() {
  const vm = useVoiceMode();
  return <Stage key={vm.mode} mode={vm.mode} options={vm.options} control={<ModeSwitch {...vm} />} />;
}

function Stage({ options, control, mode }: { options: VoiceOptions; control: React.ReactNode; mode: Mode }) {
  const [root, setRoot] = useState<HTMLElement | null>(null);
  // Voice only reads the little page in the frame, never the rest of the site.
  const voice = useVoice({ ...options, root: root ?? undefined, placeholder: "Or type: set urgency to today", talkKey: false, toggleKey: false });
  const live = voice.listening || voice.state === "hearing";
  return (
    <div className="live-grid">
      <div className="frame">
        <div className="frame-bar" aria-hidden="true">
          <span className="dots">
            <span />
            <span />
            <span />
          </span>
          <span className="url">app.saltwaterplumbing.example/jobs/new</span>
        </div>
        <div ref={setRoot}>
          <MiniBooking />
        </div>
      </div>
      <aside className="panel talk" aria-label="Voice controls" data-voice="off">
        <div>
          <h2>Talk to the form</h2>
          <p className="note">Press the button and say what you want, or tap one of these to type it for you.</p>
        </div>
        <button type="button" className="btn primary talk-btn" aria-pressed={voice.listening} onClick={() => void voice.toggle()}>
          <Mic /> {voice.listening ? "Stop listening" : "Start talking"}
        </button>
        <div className="state" aria-live="polite">
          <Wave active={live} />
          <span>
            <strong>{STATE_LABEL[voice.state] ?? "Ready"}</strong>
            {voice.heard ? <span className="sr-only">. Heard: {voice.heard}</span> : null}
          </span>
        </div>
        <ul className="tries" aria-label="Things to try">
          {TRIES.map((t) => (
            <li key={t}>
              <button type="button" className="try" onClick={async () => {
                  await voice.openPanel();
                  await voice.run(t);
                }}>
                {t}
              </button>
            </li>
          ))}
        </ul>
        <button type="button" className="btn small" onClick={() => void voice.openPanel()}>
          <Keyboard /> Type your own
        </button>
        {control}
        <p className="note" hidden={mode !== "local"}>
          Mic not handy? Everything above works by typing too.
        </p>
      </aside>
    </div>
  );
}

const JOBS = ["Blocked drain", "Hot water system", "Leaking tap", "Bathroom renovation"] as const;
const URGENCY = ["Whenever", "This week", "Today", "Emergency"] as const;
const BASE: Record<(typeof JOBS)[number], number> = { "Blocked drain": 260, "Hot water system": 1450, "Leaking tap": 180, "Bathroom renovation": 18500 };

function MiniBooking() {
  const id = useId();
  const [name, setName] = useState("");
  const [job, setJob] = useState<(typeof JOBS)[number]>("Blocked drain");
  const [urgency, setUrgency] = useState(1);
  const [afterHours, setAfterHours] = useState(false);
  const [notes, setNotes] = useState("");
  const [quote, setQuote] = useState<number>();
  const [sent, setSent] = useState(false);

  const generate = () => {
    const price = Math.round(BASE[job] * (1 + urgency * 0.15) * (afterHours ? 1.3 : 1));
    setQuote(price);
    setSent(false);
  };

  return (
    <form className="mini" onSubmit={(e) => e.preventDefault()} aria-label="New job booking">
      <h3>New job</h3>
      <p className="sub">Saltwater Plumbing, Noosa Heads</p>
      <div className="mini-grid">
        <div className="field">
          <label htmlFor={`${id}-name`}>Customer name</label>
          <input id={`${id}-name`} className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Jo Citizen" autoComplete="off" />
        </div>
        <div className="field">
          <label htmlFor={`${id}-job`}>Job type</label>
          <select id={`${id}-job`} className="select" value={job} onChange={(e) => setJob(e.target.value as (typeof JOBS)[number])}>
            {JOBS.map((j) => (
              <option key={j}>{j}</option>
            ))}
          </select>
        </div>
        <div className="field" data-voice-ticks={URGENCY.join("|")}>
          <div className="lbl-row">
            <label htmlFor={`${id}-urgency`}>Urgency</label>
            <span className="muted" aria-hidden="true">
              {URGENCY[urgency]}
            </span>
          </div>
          <input id={`${id}-urgency`} className="range" type="range" min={0} max={3} step={1} value={urgency} aria-valuetext={URGENCY[urgency]} onChange={(e) => setUrgency(Number(e.target.value))} />
          <div className="ticks" aria-hidden="true">
            {URGENCY.map((u) => (
              <span key={u}>{u}</span>
            ))}
          </div>
        </div>
        <div className="field" style={{ alignContent: "center" }}>
          <label className="check">
            <input type="checkbox" checked={afterHours} onChange={(e) => setAfterHours(e.target.checked)} /> After hours OK
          </label>
        </div>
      </div>
      <div className="field">
        <label htmlFor={`${id}-notes`}>Notes for the plumber</label>
        <textarea id={`${id}-notes`} className="textarea" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Side gate code, dog in the yard" />
      </div>
      <div className="row">
        <button type="button" className="btn primary" onClick={generate}>
          Generate quote
        </button>
        <button type="button" className="btn" disabled={quote === undefined || sent} onClick={() => setSent(true)}>
          Send quote
        </button>
      </div>
      <div className="result" data-ready={quote !== undefined} data-testid="quote" aria-live="polite">
        {quote === undefined ? (
          <span className="muted">No quote yet.</span>
        ) : (
          <>
            <strong>{sent ? `Quote sent${name ? ` to ${name}` : ""} (not really, it's a demo).` : "Quote ready"}</strong>
            <dl>
              <dt>Customer</dt>
              <dd>{name || "Not set"}</dd>
              <dt>Job</dt>
              <dd>
                {job}, {URGENCY[urgency].toLowerCase()}
                {afterHours ? ", after hours" : ""}
              </dd>
              <dt>Price</dt>
              <dd className="num">A${quote.toLocaleString("en-AU")} inc. GST</dd>
            </dl>
          </>
        )}
      </div>
    </form>
  );
}
