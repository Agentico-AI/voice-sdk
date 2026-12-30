"use client";

import type { VoiceOptions } from "@agentico-ai/voice-sdk/react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { FALLBACK_CODES } from "./guard/limits";

/**
 * The two demo modes. "local" is free: Moonshine speech in the browser and the built-in planner,
 * so nothing leaves the browser. "accuracy" is the "private" preset through /api/voice, only when the
 * server says it's set up, and it drops back to local when the server refuses with a cap.
 */

export type Mode = "local" | "accuracy";
export type ServerState = "checking" | "ready" | "off";

export function useVoiceMode() {
  const [mode, setModeRaw] = useState<Mode>("local");
  const [server, setServer] = useState<ServerState>("checking");
  const [notice, setNotice] = useState<string>();

  useEffect(() => {
    let live = true;
    fetch("/api/voice/status", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : { plan: false }))
      .then((s: { plan?: boolean; speech?: boolean }) => live && setServer(s.plan && s.speech ? "ready" : "off"))
      .catch(() => live && setServer("off"));
    return () => {
      live = false;
    };
  }, []);

  const setMode = useCallback(
    (m: Mode) => {
      if (m === "accuracy" && server !== "ready") return;
      setNotice(undefined);
      setModeRaw(m);
    },
    [server],
  );

  // The signed session cookie from /status rides along. A cap refusal switches back to Local.
  const demoFetch = useMemo<typeof fetch>(
    () => async (input, init) => {
      const res = await fetch(input, { ...init, credentials: "same-origin" });
      const code = res.headers.get("x-voice-demo-refusal");
      if (code && FALLBACK_CODES.includes(code)) {
        const body = (await res.clone().json().catch(() => ({}))) as { error?: string };
        setModeRaw("local");
        if (code !== "rate-day") setServer("off");
        setNotice(body.error ?? "Best accuracy isn't available right now, so it's back on Local mode.");
      }
      return res;
    },
    [],
  );

  const options = useMemo<VoiceOptions>(
    () =>
      mode === "accuracy"
        ? { preset: "private", endpoint: "/api/voice", fetch: demoFetch, feedback: "sounds", speakErrors: true }
        : { preset: "local", local: { model: "moonshine-tiny" } },
    [mode, demoFetch],
  );

  return { mode, setMode, server, notice, options };
}
