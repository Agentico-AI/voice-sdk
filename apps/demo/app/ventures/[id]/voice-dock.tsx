"use client";

import { useVoice, type Command } from "@agentico-ai/voice-sdk/react";
import { useRouter } from "next/navigation";
import { useMemo } from "react";

export function VoiceDock() {
  const router = useRouter();
  // Registered commands are optional: the page agent finds Brand, sliders and buttons by itself.
  const commands = useMemo<Command[]>(
    () => [
      { id: "home", label: "Go to the overview", phrases: ["go home", "(go to the) overview"], run: () => router.push("/ventures/harbour-kite/mission-brief") },
      { id: "due", label: "What's due", phrases: ["what's due (today)", "what is due (today)"], run: ({ say }) => say("Two things: finish the name check and upload brand files.") },
    ],
    [router],
  );
  const voice = useVoice({ speech: "auto", endpoint: "/api/voice", commands });
  return (
    <div className="voice-dock" data-voice="off">
      <button type="button" className="btn primary" aria-pressed={voice.listening} onClick={() => void voice.toggle()}>
        {voice.listening ? "Stop voice" : "Talk to it"}
      </button>
      <button type="button" className="btn" onClick={() => void voice.openPanel()}>
        Type a command
      </button>
    </div>
  );
}
