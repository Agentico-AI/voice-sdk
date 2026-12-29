"use client";

// A modal Radix dialog (as in shadcn/ui), to check the voice panel works while one is open.
import * as Dialog from "@radix-ui/react-dialog";
import { useVoice } from "@agentico-ai/voice-sdk/react";
import { useState } from "react";

export default function DialogPage() {
  const [open, setOpen] = useState(false);
  const [domain, setDomain] = useState("");
  const voice = useVoice({ speech: "none", endpoint: "/api/voice", uiPosition: "bottom-left" });
  return (
    <main style={{ padding: 32 }}>
      <h1>Domains</h1>
      <Dialog.Root open={open} onOpenChange={setOpen}>
        <Dialog.Trigger asChild>
          <button type="button" className="btn">Add domain</button>
        </Dialog.Trigger>
        <Dialog.Portal>
          <Dialog.Overlay style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,.5)" }} />
          <Dialog.Content style={{ position: "fixed", left: "50%", top: "40%", transform: "translate(-50%, -50%)", background: "#1b2426", padding: 24, borderRadius: 12 }} aria-describedby={undefined}>
            <Dialog.Title>Add a domain</Dialog.Title>
            <label>
              Domain <input value={domain} onChange={(e) => setDomain(e.target.value)} />
            </label>
            <button type="button" className="btn" onClick={() => void voice.openPanel()}>
              Type a command
            </button>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </main>
  );
}
