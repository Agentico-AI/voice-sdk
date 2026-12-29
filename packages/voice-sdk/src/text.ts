/** Text helpers shared by the snapshot, planner, safety gate and speech. */

// Letters from other scripts that look like Latin ones, so "Dеlete" (Cyrillic e) still reads as delete.
const LOOKALIKES: Record<string, string> = {
  "а": "a", "е": "e", "о": "o", "р": "p", "с": "c", "у": "y", "х": "x",
  "і": "i", "ј": "j", "һ": "h", "ѕ": "s", "ԁ": "d", "ԛ": "q", "ԝ": "w",
  "ο": "o", "α": "a", "ε": "e", "ι": "i", "κ": "k", "ν": "v", "ρ": "p",
  "τ": "t", "υ": "u", "χ": "x", "ı": "i",
};

/** Lowercase, fold accents, fullwidth letters and lookalikes, keep letters, digits and spaces. */
export function normalise(text: string): string {
  let out = text.normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase();
  out = out.replace(/[^\x00-\x7f]/g, (ch) => LOOKALIKES[ch] ?? ch);
  out = out.replace(/[​-‍﻿]/g, "");
  return out.replace(/[^a-z0-9%]+/g, " ").trim();
}

const STOP_WORDS = new Set(["the", "a", "an", "my", "this", "that", "to", "of", "on", "in", "for", "please", "button", "link", "tab", "page", "section", "field", "box", "slider"]);

export function tokens(text: string): string[] {
  return normalise(text)
    .split(" ")
    .filter((t) => t && !STOP_WORDS.has(t));
}

/** Simple stemming so "concepts" matches "concept" and "generating" matches "generate". */
function stem(word: string): string {
  if (word.length > 5 && word.endsWith("ing")) return word.slice(0, -3);
  if (word.length > 4 && word.endsWith("es")) return word.slice(0, -2);
  if (word.length > 3 && word.endsWith("s")) return word.slice(0, -1);
  if (word.length > 4 && word.endsWith("e")) return word.slice(0, -1);
  return word;
}

function wordsMatch(a: string, b: string): number {
  if (a === b) return 1;
  const sa = stem(a);
  const sb = stem(b);
  if (sa === sb) return 0.9;
  if (sa.length >= 4 && sb.startsWith(sa)) return 0.7;
  if (sb.length >= 4 && sa.startsWith(sb)) return 0.6;
  return 0;
}

/**
 * How well the spoken words name a control, 0 to 1. Every query word should appear in the
 * label (recall matters most), and a label with fewer extra words wins a tie.
 */
export function similarity(query: string, name: string): number {
  const q = tokens(query);
  const n = tokens(name);
  if (!q.length || !n.length) return 0;
  let hit = 0;
  const used = new Set<number>();
  for (const qw of q) {
    let best = 0;
    let bestIdx = -1;
    n.forEach((nw, i) => {
      if (used.has(i)) return;
      const s = wordsMatch(qw, nw);
      if (s > best) {
        best = s;
        bestIdx = i;
      }
    });
    if (bestIdx >= 0) used.add(bestIdx);
    hit += best;
  }
  const recall = hit / q.length;
  const precision = hit / n.length;
  // Recall-weighted F-score: "generate" should still find "Generate concepts".
  if (recall === 0) return 0;
  const beta2 = 4;
  return ((1 + beta2) * recall * precision) / (beta2 * precision + recall);
}

/** Collapse whitespace. */
export function clean(text: string | null | undefined): string {
  return (text ?? "").replace(/\s+/g, " ").trim();
}

/** Sentence-sized pieces of about 240 characters; the first is one sentence so it starts fast. */
export function splitForSpeech(text: string, max = 1400): string[] {
  const cleanText = text.replace(/\s+/g, " ").trim().slice(0, max);
  if (!cleanText) return [];
  const sentences = cleanText.match(/[^.!?]+[.!?]+["')\]]*\s*|[^.!?]+$/g) ?? [cleanText];
  const out: string[] = [];
  let current = "";
  for (const s of sentences) {
    if (current && (current.length + s.length > 240 || out.length === 0)) {
      out.push(current.trim());
      current = "";
    }
    current += s;
  }
  if (current.trim()) out.push(current.trim());
  return out.length ? out : [cleanText];
}

/** Turn markdown into something pleasant to listen to. */
export function speakableText(markdown: string, maxChars = 1200): string {
  const text = markdown
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/^\s*[-*+]\s+/gm, "")
    .replace(/\*\*|__|\*|_/g, "")
    .replace(/\|/g, ", ")
    .replace(/[\u2013\u2014]/g, ", ")
    .replace(/\s+/g, " ")
    .trim();
  if (text.length <= maxChars) return text;
  const cut = text.slice(0, maxChars);
  const lastStop = Math.max(cut.lastIndexOf(". "), cut.lastIndexOf("? "), cut.lastIndexOf("! "));
  return `${cut.slice(0, lastStop > 200 ? lastStop + 1 : maxChars)} The rest is on screen.`;
}

/** Drop speaker tags and bracketed sound tags from a transcript. */
export function cleanTranscript(text: string): string {
  return text
    .replace(/<\|[^|]*\|>/g, "")
    .replace(/\[(?:[a-z][a-z _-]{1,20})\]/gi, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** "a, b, and c" for read-backs. */
export function listJoin(items: string[]): string {
  if (items.length <= 1) return items.join("");
  return `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`;
}
