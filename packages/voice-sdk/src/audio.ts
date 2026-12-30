/**
 * Browsers record webm/opus (Chrome, Firefox, Edge) or mp4 (Safari), and some speech models,
 * like Microsoft MAI-Transcribe, only take WAV. So recordings are converted to 16 kHz mono
 * 16-bit WAV in the browser before upload: about 32 KB a second, so a minute is under 2 MB.
 */

export const WAV_SAMPLE_RATE = 16_000;

/** PCM samples (-1 to 1) to a WAV file. */
export function encodeWav(samples: Float32Array, sampleRate = WAV_SAMPLE_RATE): Blob {
  const bytes = samples.length * 2;
  const view = new DataView(new ArrayBuffer(44 + bytes));
  const text = (at: number, s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(at + i, s.charCodeAt(i));
  };
  text(0, "RIFF");
  view.setUint32(4, 36 + bytes, true);
  text(8, "WAVE");
  text(12, "fmt ");
  view.setUint32(16, 16, true); // fmt chunk size
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true); // byte rate
  view.setUint16(32, 2, true); // block align
  view.setUint16(34, 16, true); // bits per sample
  text(36, "data");
  view.setUint32(40, bytes, true);
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]!));
    view.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  return new Blob([view.buffer], { type: "audio/wav" });
}

/** Mix an AudioBuffer's channels down to one. */
export function toMono(channels: Float32Array[]): Float32Array {
  if (channels.length === 1) return channels[0]!;
  const out = new Float32Array(channels[0]!.length);
  for (const ch of channels) for (let i = 0; i < out.length; i++) out[i]! += ch[i]! / channels.length;
  return out;
}

/** A recording to 16 kHz mono WAV. decodeAudioData resamples to the context's rate. */
export async function recordingToWav(blob: Blob): Promise<Blob> {
  if (blob.type === "audio/wav") return blob;
  const Ctx = (globalThis as { OfflineAudioContext?: typeof OfflineAudioContext }).OfflineAudioContext;
  if (!Ctx) throw new Error("no OfflineAudioContext");
  const ctx = new Ctx(1, 1, WAV_SAMPLE_RATE);
  const decoded = await ctx.decodeAudioData(await blob.arrayBuffer());
  const channels = Array.from({ length: decoded.numberOfChannels }, (_, i) => decoded.getChannelData(i));
  return encodeWav(toMono(channels), decoded.sampleRate);
}

/** A recording to 16 kHz mono samples, for a speech model running in the browser. */
export async function recordingToSamples(blob: Blob): Promise<Float32Array> {
  const Ctx = (globalThis as { OfflineAudioContext?: typeof OfflineAudioContext }).OfflineAudioContext;
  if (!Ctx) throw new Error("no OfflineAudioContext");
  const ctx = new Ctx(1, 1, WAV_SAMPLE_RATE);
  const decoded = await ctx.decodeAudioData(await blob.arrayBuffer());
  const channels = Array.from({ length: decoded.numberOfChannels }, (_, i) => decoded.getChannelData(i));
  return Float32Array.from(toMono(channels));
}
