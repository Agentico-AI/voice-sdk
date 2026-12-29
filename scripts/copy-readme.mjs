// Copies the root README into the package before it's packed, with repo-relative links made absolute for npm.
import { readFileSync, writeFileSync } from "node:fs";

const base = "https://github.com/Agentico-AI/voice-sdk/blob/main/";
const text = readFileSync(new URL("../README.md", import.meta.url), "utf8").replace(/\]\(\.\/([^)]+)\)/g, (_, path) => `](${base}${path})`);
writeFileSync(new URL("../packages/voice-sdk/README.md", import.meta.url), text);
