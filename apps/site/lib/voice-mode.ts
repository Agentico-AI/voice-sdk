"use client";

import type { VoiceOptions } from "@agentico-ai/voice-sdk/react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { FALLBACK_CODES, type RefusalCode } from "./guard/limits";

/**
 * The two demo modes. "local" is free: Moonshine speech in the browser and the built-in planner,
 * nothing sent anywhere. "accuracy" is the "private" preset through /api/voice, only when the
 * server says it's set up, and it drops back to local when the server refuses with a cap.
 */

export type Mode = "local" | "accuracy";
export type ServerState = "checking" | "ready" | "off";

function sessionId(): string {
  try {
    let id = sessionStorage.getItem("vd-session");
    if (!id) {
      id = crypto.randomUUID();
      sessionStorage.setItem("vd-session", id);
    }
    return id;
  } catch {
    return "no-storage-session";
  }
}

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

  // Every server call carries the tab's session id, and a cap refusal switches back to Local.
  const demoFetch = useMemo<typeof fetch>(
    () => async (input, init) => {
      const headers = new Headers(init?.headers);
      headers.set("x-demo-session", sessionId());
      const res = await fetch(input, { ...init, headers });
      const code = res.headers.get("x-voice-demo-refusal") as RefusalCode | "bot" | null;
      if (code && (FALLBACK_CODES.includes(code as RefusalCode) || code === "bot")) {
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
