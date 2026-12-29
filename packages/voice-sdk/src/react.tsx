"use client";

import { useCallback, useEffect, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from "react";
import type { Command, VoiceController, VoiceOptions, VoiceState } from "./index";

/**
 * React bindings. The core (page reader, planner, audio code) is loaded with import() on the
 * first press, so a page only ships this small launcher until someone uses voice.
 */

export type { Command, VoiceOptions, VoiceState } from "./index";

export interface UseVoice {
  state: VoiceState;
  listening: boolean;
  /** Last thing heard or typed. */
  heard?: string;
  /** Last read-back. */
  said?: string;
  error?: string;
  /** A step waiting for a yes. */
  question?: string;
  start: () => Promise<void>;
  stop: () => void;
  toggle: () => Promise<void>;
  run: (text: string) => Promise<string>;
  confirm: () => void;
  cancel: () => void;
  /** Open the panel for typing, no mic. */
  openPanel: () => Promise<void>;
  /** Push-to-talk: call on key or pointer down, and pushEnd on up. */
  pushStart: () => Promise<void>;
  pushEnd: () => void;
  instance: () => VoiceController | undefined;
}

export function useVoice(options: VoiceOptions = {}): UseVoice {
  const optsRef = useRef(options);
  optsRef.current = options;
  const navRef = useRef<VoiceController | undefined>(undefined);
  const loading = useRef<Promise<VoiceController> | undefined>(undefined);
  const [state, setState] = useState<VoiceState>("idle");
  const [listening, setListening] = useState(false);
  const [heard, setHeard] = useState<string>();
  const [said, setSaid] = useState<string>();
  const [error, setError] = useState<string>();
  const [question, setQuestion] = useState<string>();

  const load = useCallback(async (): Promise<VoiceController> => {
    if (navRef.current) return navRef.current;
    loading.current ??= import("./index").then(({ createVoice }) => {
      const nav = createVoice(optsRef.current);
      nav.on("state", (s) => {
        setState(s);
        if (s !== "confirming") setQuestion(undefined);
      });
      nav.on("mic", ({ open }) => setListening(open));
      nav.on("heard", (t) => {
        setHeard(t);
        setError(undefined);
      });
      nav.on("done", ({ said }) => setSaid(said));
      nav.on("error", ({ message }) => setError(message));
      nav.on("confirm", ({ question }) => setQuestion(question));
      navRef.current = nav;
      return nav;
    });
    return loading.current;
  }, []);

  // Keep registered commands current without rebuilding the instance.
  const commands: Command[] | undefined = options.commands;
  useEffect(() => {
    if (commands) navRef.current?.setCommands(commands);
  }, [commands]);

  // Until the core has loaded, a small listener here catches the hotkey; after that the core handles it.
  const hotkey = options.hotkey === undefined ? "Alt+V" : options.hotkey;
  const push = options.mode === "push";
  useEffect(() => {
    if (!hotkey || typeof window === "undefined") return;
    const h = splitHotkey(hotkey);
    let released = false;
    const down = (e: KeyboardEvent) => {
      if (navRef.current || e.repeat || !hotkeyDown(h, e)) return;
      e.preventDefault();
      released = false;
      void load().then(async (nav) => {
        if (!push) return nav.toggle();
        await nav.pushStart();
        if (released) nav.pushEnd();
      });
    };
    const up = () => {
      released = true;
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
    };
  }, [hotkey, push, load]);

  useEffect(
    () => () => {
      navRef.current?.destroy();
      navRef.current = undefined;
      loading.current = undefined;
    },
    [],
  );

  const start = useCallback(async () => (await load()).start(), [load]);
  const stop = useCallback(() => navRef.current?.stop(), []);
  const toggle = useCallback(async () => {
    const nav = await load();
    if (nav.listening) nav.stop();
    else await nav.start();
  }, [load]);
  const run = useCallback(async (text: string) => (await load()).run(text), [load]);
  const confirm = useCallback(() => navRef.current?.confirm(), []);
  const cancel = useCallback(() => navRef.current?.cancel(), []);
  const openPanel = useCallback(async () => (await load()).openPanel(), [load]);
  const pushStart = useCallback(async () => (await load()).pushStart(), [load]);
  const pushEnd = useCallback(() => navRef.current?.pushEnd(), []);

  return { state, listening, heard, said, error, question, start, stop, toggle, run, confirm, cancel, openPanel, pushStart, pushEnd, instance: () => navRef.current };
}

// A copy of the core's hotkey matcher, so the launcher doesn't have to load the core to hear the key.
function splitHotkey(spec: string) {
  const parts = spec.split("+").map((p) => p.trim().toLowerCase()).filter(Boolean);
  const mods = parts.slice(0, -1);
  return {
    key: parts.at(-1) ?? "",
    alt: mods.includes("alt") || mods.includes("option"),
    ctrl: mods.includes("control") || mods.includes("ctrl"),
    shift: mods.includes("shift"),
    meta: mods.includes("meta") || mods.includes("cmd") || mods.includes("command"),
  };
}

function hotkeyDown(h: ReturnType<typeof splitHotkey>, e: KeyboardEvent): boolean {
  const k = h.key;
  const keyOk =
    k === "space" ? e.code === "Space" || e.key === " " : /^[a-z]$/.test(k) ? e.code === `Key${k.toUpperCase()}` || e.key.toLowerCase() === k : /^[0-9]$/.test(k) ? e.code === `Digit${k}` || e.key === k : e.key.toLowerCase() === k || e.code.toLowerCase() === k;
  return keyOk && e.altKey === h.alt && e.ctrlKey === h.ctrl && e.shiftKey === h.shift && e.metaKey === h.meta;
}

export interface VoiceButtonProps extends VoiceOptions, Omit<ButtonHTMLAttributes<HTMLButtonElement>, "onClick" | "children"> {
  children?: ReactNode | ((v: UseVoice) => ReactNode);
}

const OPTION_KEYS = ["speech", "endpoint", "lang", "commands", "agent", "planner", "ui", "speakBack", "readOnlyTools", "fetch", "root", "mode", "hotkey"] as const;

/** One button: press to talk, press again to stop. With mode="push", hold it while you talk. Unstyled apart from what you pass in. */
export function VoiceButton(props: VoiceButtonProps) {
  const options: VoiceOptions = {};
  const rest: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(props)) {
    if ((OPTION_KEYS as readonly string[]).includes(k)) (options as Record<string, unknown>)[k] = v;
    else if (k !== "children") rest[k] = v;
  }
  const voice = useVoice(options);
  const hotkey = options.hotkey === undefined ? "Alt+V" : options.hotkey || undefined;
  if (options.mode === "push") {
    const end = () => voice.pushEnd();
    return (
      <button
        type="button"
        aria-keyshortcuts={hotkey}
        data-state={voice.state}
        {...(rest as ButtonHTMLAttributes<HTMLButtonElement>)}
        onPointerDown={(e) => {
          e.preventDefault();
          void voice.pushStart();
        }}
        onPointerUp={end}
        onPointerCancel={end}
        onPointerLeave={end}
        onKeyDown={(e) => {
          if ((e.key === " " || e.key === "Enter") && !e.repeat) {
            e.preventDefault();
            void voice.pushStart();
          }
        }}
        onKeyUp={(e) => {
          if (e.key === " " || e.key === "Enter") end();
        }}
      >
        {typeof props.children === "function" ? props.children(voice) : (props.children ?? "Hold to talk")}
      </button>
    );
  }
  // The visible text is the accessible name; aria-pressed says whether it's on.
  const label = voice.listening ? "Stop voice control" : "Start voice control";
  return (
    <button
      type="button"
      aria-pressed={voice.listening}
      aria-keyshortcuts={hotkey}
      data-state={voice.state}
      {...(rest as ButtonHTMLAttributes<HTMLButtonElement>)}
      onClick={() => void voice.toggle()}
    >
      {typeof props.children === "function" ? props.children(voice) : (props.children ?? label)}
    </button>
  );
}
