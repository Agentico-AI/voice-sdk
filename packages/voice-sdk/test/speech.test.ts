// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import { createVoice, FallbackVoice, SpeechFailure, type Voice } from "../src";
import { mount } from "./fixtures";

function fakeVoice(kind: "gateway" | "browser", fail = false): Voice & { said: string[] } {
  const said: string[] = [];
  return {
    kind,
    said,
    unlock() {},
    cancel() {},
    async speak(text: string) {
      if (fail) throw new SpeechFailure("Gateway down", "provider");
      said.push(text);
      return true;
    },
  };
}

describe("fallback", () => {
  it("drops to the browser voice when the gateway fails, and stays there", async () => {
    const gw = fakeVoice("gateway", true);
    const br = fakeVoice("browser");
    const onFallback = vi.fn();
    const v = new FallbackVoice(gw, br, onFallback);
    expect(await v.speak("one")).toBe(true);
    expect(await v.speak("two")).toBe(true);
    expect(br.said).toEqual(["one", "two"]);
    expect(onFallback).toHaveBeenCalledTimes(1);
    expect(v.kind).toBe("browser");
  });

  it("uses the model planner when the local one isn't sure, sending only the control list", async () => {
    mount();
    const bodies: string[] = [];
    const fetchImpl = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
      const u = String(url);
      if (u.endsWith("/status")) return Response.json({ speech: true, plan: true });
      bodies.push(String(init?.body));
      const req = JSON.parse(String(init?.body)) as { controls: string };
      const id = Number(/\[(\d+)\] link "Brand/.exec(req.controls)![1]);
      return Response.json({ steps: [{ action: "click", id }], say: "Brand is open." });
    }) as unknown as typeof fetch;
    const nav = createVoice({ speech: "auto", speakBack: false, fetch: fetchImpl, agent: { settleMs: 5 } });
    const said = await nav.run("I reckon the logo stuff lives somewhere, take a squiz");
    expect(document.querySelector("main h2")?.textContent).toBe("Brand");
    expect(said).toBe("Opened Brand. Brand is open.");
    expect(bodies[0]).not.toContain("kitesurf gear");
    nav.destroy();
  });

  it("keeps working with the local planner when the server is missing", async () => {
    mount();
    const fetchImpl = vi.fn(async () => new Response("nope", { status: 404 })) as unknown as typeof fetch;
    const nav = createVoice({ speech: "auto", speakBack: false, fetch: fetchImpl, agent: { settleMs: 5 } });
    expect(await nav.run("open brand")).toBe("Opened Brand.");
    expect(await nav.gatewayStatus()).toBe(false);
    nav.destroy();
  });
});
