"use client";

import { useVoice, type Command } from "@agentico-ai/voice-sdk/react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { ThemeToggle } from "@/components/client";
import { Keyboard, Mark, Mic } from "@/components/icons";
import { ModeSwitch, STATE_LABEL, Wave } from "@/components/mode-switch";
import { useVoiceMode } from "@/lib/voice-mode";
import type { VoiceOptions } from "@agentico-ai/voice-sdk/react";
import { AGENTICO } from "@/lib/site";
import { DemoStore } from "./store";

const LINKS = [
  { href: "/demo", label: "Board" },
  { href: "/demo/new", label: "New project" },
  { href: "/demo/clients", label: "Clients" },
  { href: "/demo/settings", label: "Settings" },
];

export function DemoShell({ children }: { children: ReactNode }) {
  const vm = useVoiceMode();
  const path = usePathname();
  // The V and Alt+V shortcuts can be turned off, for anyone whose keyboard or screen reader needs V.
  const [keys, setKeysRaw] = useState(true);
  useEffect(() => {
    try {
      if (localStorage.getItem("vd-shortcuts") === "off") setKeysRaw(false);
    } catch {}
  }, []);
  const setKeys = (on: boolean) => {
    setKeysRaw(on);
    try {
      localStorage.setItem("vd-shortcuts", on ? "on" : "off");
    } catch {}
  };
  return (
    <DemoStore>
      <a className="skip" href="#demo-main">
        Skip to content
      </a>
      <div className="d-app">
        <aside className="d-side">
          <Link className="brand d-brand" href="/demo">
            <Mark /> Coastline Studio
          </Link>
          <nav aria-label="Projects app">
            <ul>
              {LINKS.map((l) => (
                <li key={l.href}>
                  <Link href={l.href} aria-current={path === l.href ? "page" : undefined}>
                    {l.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
          <div className="d-side-foot" data-voice="off">
            <p>A pretend studio for trying Voice SDK. Its data is kept in this tab's session storage and cleared when you close the tab, so use made-up details.</p>
            <p>
              <a href="https://voicesdk.dev">voicesdk.dev</a> · Built by <a href={AGENTICO}>Agentico</a>
            </p>
          </div>
        </aside>
        <div className="d-body">
          <VoiceBar key={`${vm.mode}-${keys}`} keys={keys} setKeys={setKeys} options={vm.options} control={<ModeSwitch {...vm} compact />} />
          <main id="demo-main" className="d-main">
            {children}
          </main>
        </div>
      </div>
    </DemoStore>
  );
}

const HINTS = ["Go to new project", "Set the budget to 20000 and then choose high", "Click Generate task list", "Add client Noosa Bakery", "Delete Hinterland Physio"];

function VoiceBar({ options, control, keys, setKeys }: { options: VoiceOptions; control: ReactNode; keys: boolean; setKeys: (on: boolean) => void }) {
  const router = useRouter();
  const commands = useMemo<Command[]>(
    () => [
      { id: "board", label: "Go to the board", phrases: ["go home", "(go to the) board", "show (me) the board"], run: () => router.push("/demo") },
      { id: "help", label: "What can I say", phrases: ["what can I say", "help"], run: ({ say }) => say("Try: go to new project, set the budget to 20,000, then click Generate task list.") },
    ],
    [router],
  );
  const voice = useVoice({ ...options, commands, navigate: (p) => router.push(p), placeholder: "Or type: go to clients", ...(keys ? {} : { talkKey: false, toggleKey: false }) });
  return (
    <header className="d-bar" data-voice="off">
      <div className="d-voice">
        <button type="button" className="btn primary" aria-pressed={voice.listening} onClick={() => void voice.toggle()}>
          <Mic /> {voice.listening ? "Stop listening" : "Talk to it"}
        </button>
        <button type="button" className="btn" onClick={() => void voice.openPanel()}>
          <Keyboard /> Type a command
        </button>
        <span className="state" aria-live="polite">
          <Wave active={voice.listening || voice.state === "hearing"} bars={12} />
          <strong>{STATE_LABEL[voice.state] ?? "Ready"}</strong>
        </span>
      </div>
      <div className="d-mode">{control}</div>
      <p className="d-hints">
        <span className="muted">Try saying </span>
        {HINTS.map((h, i) => (
          <span key={h}>
            &ldquo;{h}&rdquo;{i < HINTS.length - 1 ? ", " : "."}
          </span>
        ))}{" "}
        {keys ? (
          <span className="muted">
            Hold <kbd>V</kbd> to talk, or press <kbd>Alt</kbd>+<kbd>V</kbd> for hands-free.
          </span>
        ) : null}{" "}
        <label className="check d-keys">
          <input type="checkbox" checked={keys} onChange={(e) => setKeys(e.target.checked)} /> Keyboard shortcuts
        </label>
      </p>
      <div className="d-theme">
        <ThemeToggle />
      </div>
    </header>
  );
}
