// @vitest-environment jsdom
// Regression tests for the findings of the independent review (29 Dec 2026).
import { afterEach, describe, expect, it, vi } from "vitest";
import { createVoice, GatewayEar, GatewayVoice, snapshot, type VoiceController } from "../src";
import { defineVoiceElement } from "../src/element";
import { mount } from "./fixtures";

let nav: VoiceController | undefined;
afterEach(() => {
  nav?.destroy();
  nav = undefined;
  document.body.innerHTML = "";
});
const make = () => (nav = createVoice({ speech: "none", speakBack: false, planner: "local", agent: { settleMs: 5 } }));
const brand = async () => {
  const fx = mount();
  await make().run("open brand");
  return fx;
};

describe("confirm answers", () => {
  it("treats 'yes, actually cancel that' as a no", async () => {
    const fx = await brand();
    nav!.on("confirm", () => setTimeout(() => void nav!.handleText("Yes, actually cancel that"), 5));
    await nav!.run("delete venture");
    expect(fx.deleted).toBe(0);
  });

  it("accepts a plain yes", async () => {
    const fx = await brand();
    nav!.on("confirm", () => setTimeout(() => void nav!.handleText("Yes please"), 5));
    await nav!.run("delete venture");
    expect(fx.deleted).toBe(1);
  });

  it("works when a listener confirms synchronously", async () => {
    const fx = await brand();
    nav!.on("confirm", () => nav!.confirm());
    await nav!.run("delete venture");
    expect(fx.deleted).toBe(1);
  });

  it("a new request drops the waiting question instead of leaving it hanging", async () => {
    const fx = await brand();
    const first = nav!.run("delete venture");
    await new Promise((r) => setTimeout(r, 10));
    await nav!.run("go to logos");
    await expect(first).resolves.toBeDefined();
    expect(fx.deleted).toBe(0);
  });

  it("cancels a confirmed step if the button now belongs to a different row", async () => {
    document.body.innerHTML = `<ul><li data-id="a">Invoice A <button>Delete</button></li></ul>`;
    let clicks = 0;
    document.querySelector("button")!.addEventListener("click", () => clicks++);
    make();
    nav!.on("confirm", () =>
      setTimeout(() => {
        const li = document.querySelector("li")!;
        li.setAttribute("data-id", "b");
        li.firstChild!.textContent = "Invoice B ";
        nav!.confirm();
      }, 5),
    );
    await nav!.run("click delete");
    expect(clicks).toBe(0);
  });
});

describe("safety gaps", () => {
  it("setting a publish switch asks first", async () => {
    document.body.innerHTML = `<label><input type="checkbox" role="switch"> Publish to the web</label>`;
    make();
    const asked: string[] = [];
    nav!.on("confirm", (c) => {
      asked.push(c.question);
      nav!.cancel();
    });
    await nav!.run("set publish to the web to on");
    expect(asked.length).toBe(1);
    expect((document.querySelector("input") as HTMLInputElement).checked).toBe(false);
  });

  it("a Continue button in a dialog headed Delete account asks first", async () => {
    document.body.innerHTML = `<div role="dialog"><h2>Delete account?</h2><button>Continue</button></div>`;
    make();
    let asked = 0;
    nav!.on("confirm", () => {
      asked++;
      nav!.cancel();
    });
    await nav!.run("click continue");
    expect(asked).toBe(1);
  });

  it("a submit button outside its payment form still asks", async () => {
    document.body.innerHTML = `<form id="payment" aria-label="Payment"></form><button form="payment">Continue</button>`;
    make();
    let asked = 0;
    nav!.on("confirm", () => {
      asked++;
      nav!.cancel();
    });
    await nav!.run("click continue");
    expect(asked).toBe(1);
  });

  it("a command named Delete asks even without a risk flag", async () => {
    document.body.innerHTML = "<main></main>";
    make();
    let ran = 0;
    nav!.registerCommand({ id: "del", label: "Delete venture", phrases: ["delete (the) venture"], run: () => void ran++ });
    nav!.on("confirm", () => nav!.cancel());
    await nav!.run("delete the venture");
    expect(ran).toBe(0);
  });

  it("catches camelCase card and code fields with no label", () => {
    document.body.innerHTML = `<input name="cardNumber"><input id="verificationCode"><input name="otp_code"><input aria-label="Steer it">`;
    const sens = snapshot().controls.map((c) => c.sensitive);
    expect(sens).toEqual([true, true, true, false]);
  });

  it("stops at a clause it can't place, so later steps don't run", async () => {
    document.body.innerHTML = `<button>Send</button>`;
    let sent = 0;
    document.querySelector("button")!.addEventListener("click", () => sent++);
    make();
    nav!.on("confirm", () => nav!.confirm());
    const said = await nav!.run("set the recipient to Alice and then click send");
    expect(sent).toBe(0);
    expect(said).toMatch(/couldn't/);
  });
});

describe("lifecycle", () => {
  it("'stop listening' closes everything rather than listening again", async () => {
    document.body.innerHTML = "<main></main>";
    make();
    const stop = vi.spyOn(nav!, "stop");
    await nav!.handleText("stop listening");
    expect(stop).toHaveBeenCalled();
  });

  it("a transcript that arrives after Stop is dropped", async () => {
    let release!: (r: Response) => void;
    const fetchImpl = vi.fn(() => new Promise<Response>((r) => (release = r))) as unknown as typeof fetch;
    const onText = vi.fn();
    const ear = new GatewayEar("/api/voice", { onText, onError: vi.fn() }, fetchImpl, false, "original");
    const pending = (ear as unknown as { transcribe(b: Blob): Promise<void> }).transcribe(new Blob(["x"], { type: "audio/webm" }));
    ear.close();
    release(Response.json({ text: "delete everything" }));
    await pending;
    expect(onText).not.toHaveBeenCalled();
  });

  it("cancelling Gateway playback settles the reply so run() can't hang", async () => {
    const proto = HTMLMediaElement.prototype as unknown as Record<string, unknown>;
    proto.play = () => Promise.resolve();
    proto.pause = () => undefined;
    proto.load = () => undefined;
    (URL as unknown as Record<string, unknown>).createObjectURL = () => "blob:x";
    (URL as unknown as Record<string, unknown>).revokeObjectURL = () => undefined;
    const fetchImpl = vi.fn(async () => new Response(new Blob([new Uint8Array([1])]), { status: 200 })) as unknown as typeof fetch;
    const voice = new GatewayVoice("/api/voice", fetchImpl);
    const speaking = voice.speak("Hello there.");
    await new Promise((r) => setTimeout(r, 10));
    voice.cancel();
    await expect(speaking).resolves.toBe(false);
  });

  it("<voice-button> keeps the default endpoint when the attribute is missing", () => {
    defineVoiceElement();
    document.body.innerHTML = `<voice-button speech="none"></voice-button>`;
    const el = document.querySelector("voice-button") as unknown as { openPanel(): void; voice?: VoiceController };
    el.openPanel();
    expect(el.voice!.options.endpoint).toBe("/api/voice");
    el.voice!.destroy();
  });
});
