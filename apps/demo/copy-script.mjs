// Copy the script-tag bundle so public/plain.html can load it like a CDN would.
import { copyFileSync, existsSync } from "node:fs";
const src = new URL("../../packages/voice-sdk/dist/voice.global.js", import.meta.url);
if (existsSync(src)) copyFileSync(src, new URL("./public/voice.js", import.meta.url));
else console.warn("Run `npm run build` at the repo root first to make the script-tag bundle.");
