/**
 * Short feedback sounds made with Web Audio, so there are no files to load: a bright two-note
 * ding when something worked and a low, dull tone when it didn't. Quiet by design.
 */

type Note = { freq: number; at: number; length: number; type: OscillatorType; gain: number };

const SOUNDS: Record<"ok" | "fail", Note[]> = {
  ok: [
    { freq: 880, at: 0, length: 0.09, type: "sine", gain: 0.12 },
    { freq: 1318.5, at: 0.08, length: 0.16, type: "sine", gain: 0.1 },
  ],
  fail: [
    { freq: 196, at: 0, length: 0.22, type: "triangle", gain: 0.16 },
    { freq: 155.6, at: 0.14, length: 0.28, type: "triangle", gain: 0.14 },
  ],
};

export class Chimes {
  private ctx?: AudioContext;

  /** Call from a key press or click: browsers only start audio after a gesture. */
  unlock(): void {
    try {
      const Ctx = (globalThis as { AudioContext?: typeof AudioContext }).AudioContext;
      if (!Ctx) return;
      this.ctx ??= new Ctx();
      void this.ctx.resume?.().catch(() => undefined);
    } catch {
      /* no audio */
    }
  }

  play(kind: "ok" | "fail"): void {
    const ctx = this.ctx;
    if (!ctx) return;
    try {
      const now = ctx.currentTime;
      for (const n of SOUNDS[kind]) {
        const osc = ctx.createOscillator();
        const amp = ctx.createGain();
        osc.type = n.type;
        osc.frequency.value = n.freq;
        // A quick attack and a smooth fade, so it doesn't click.
        amp.gain.setValueAtTime(0.0001, now + n.at);
        amp.gain.exponentialRampToValueAtTime(n.gain, now + n.at + 0.012);
        amp.gain.exponentialRampToValueAtTime(0.0001, now + n.at + n.length);
        osc.connect(amp).connect(ctx.destination);
        osc.start(now + n.at);
        osc.stop(now + n.at + n.length + 0.02);
      }
    } catch {
      /* no audio */
    }
  }

  close(): void {
    void this.ctx?.close?.().catch(() => undefined);
    this.ctx = undefined;
  }
}
