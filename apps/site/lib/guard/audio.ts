/**
 * The demo only takes uncompressed PCM WAV (what the browser sends by default), so the length
 * of a recording can be read from its header before anything is paid for. Compressed audio
 * could hide a long recording in a small file.
 */

export const MAX_AUDIO_SECONDS = 15;
export const MAX_AUDIO_BYTES = 512 * 1024;

export type WavCheck = { ok: true; seconds: number } | { ok: false; error: string };

export function checkWav(bytes: Uint8Array, maxSeconds = MAX_AUDIO_SECONDS): WavCheck {
  const bad = { ok: false as const, error: "Send a WAV recording." };
  if (bytes.byteLength < 44) return bad;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const tag = (at: number) => String.fromCharCode(bytes[at]!, bytes[at + 1]!, bytes[at + 2]!, bytes[at + 3]!);
  if (tag(0) !== "RIFF" || tag(8) !== "WAVE") return bad;
  let at = 12;
  let byteRate = 0;
  let format = 0;
  let channels = 0;
  let sampleRate = 0;
  let bits = 0;
  let dataBytes = -1;
  while (at + 8 <= bytes.byteLength) {
    const id = tag(at);
    const size = view.getUint32(at + 4, true);
    if (id === "fmt " && size >= 16 && at + 24 <= bytes.byteLength) {
      format = view.getUint16(at + 8, true);
      channels = view.getUint16(at + 10, true);
      sampleRate = view.getUint32(at + 12, true);
      byteRate = view.getUint32(at + 16, true);
      bits = view.getUint16(at + 22, true);
    } else if (id === "data") {
      // Count what's really there, whatever the header claims.
      dataBytes = Math.min(size, bytes.byteLength - (at + 8));
      break;
    }
    at += 8 + size + (size % 2);
  }
  if (format !== 1 || channels < 1 || channels > 2 || bits !== 16 || sampleRate < 8000 || sampleRate > 48000 || dataBytes < 0) return bad;
  if (byteRate !== sampleRate * channels * 2) return bad;
  const seconds = dataBytes / byteRate;
  if (seconds > maxSeconds) return { ok: false, error: `Keep it under ${maxSeconds} seconds.` };
  return { ok: true, seconds };
}
