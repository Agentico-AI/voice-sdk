// @vitest-environment jsdom
// Fixes from the Launcha local speech trial (30 Dec 2026).
import { describe, expect, it } from "vitest";
import { voiceRoutes } from "../src/next";
import { closeLocalSpeech, preloadLocalSpeech } from "../src/local";
import * as react from "../src/react";
import { Overlay } from "../src/overlay";

const url = (a: string) => `http://x/api/voice/${a}`;

describe("speech: false on the server", () => {
  it("turns off transcribe and speak and reports it in status", async () => {
    const { GET, POST } = voiceRoutes({ speech: false, configured: () => true, allowAnonymous: true });
    expect(await (await GET(new Request(url("status")))).json()).toEqual({ speech: false, plan: true, tools: false });
    expect((await POST(new Request(url("transcribe"), { method: "POST", body: "x" }))).status).toBe(404);
    expect((await POST(new Request(url("speak"), { method: "POST", body: "{}" }))).status).toBe(404);
  });
});

describe("local revision", () => {
  it("passes the pinned revision to the worker", async () => {
    const posted: { type: string; revision?: string }[] = [];
    class FakeWorker {
      onmessage: ((e: MessageEvent) => void) | null = null;
      onerror: (() => void) | null = null;
      postMessage(m: { type: string; revision?: string }) {
        posted.push(m);
        if (m.type === "load") setTimeout(() => this.onmessage?.({ data: { type: "ready", device: "wasm x1" } } as MessageEvent), 1);
      }
      terminate() {}
    }
    closeLocalSpeech();
    await preloadLocalSpeech({ revision: "abc123", worker: () => new FakeWorker() as unknown as Worker });
    expect(posted[0]!.revision).toBe("abc123");
    closeLocalSpeech();
  });
});

describe("/react", () => {
  it("exports preloadLocalSpeech", () => {
    expect(typeof react.preloadLocalSpeech).toBe("function");
  });
});

describe("push-to-talk asleep state", () => {
  it("says Asleep between presses and Listening while held", () => {
    const n = () => {};
    const o = new Overlay({ onText: n, onStop: n, onConfirm: n, onCancel: n, onClose: n });
    const text = () => o.host.shadowRoot?.textContent ?? "";
    o.setState("listening", true, true);
    expect(text()).toContain("Asleep");
    o.setState("hearing", true, true);
    expect(text()).toContain("Listening");
    o.setState("listening", true, false);
    expect(text()).toContain("Listening");
    o.setState("hearing", true, false);
    expect(text()).toContain("Hearing you");
  });
});
