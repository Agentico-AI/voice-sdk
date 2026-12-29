// Fails if any source, doc or config file contains an em dash (U+2014).
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const SKIP = new Set(["node_modules", "dist", ".next", ".git", "test-results", "playwright-report"]);
const EXT = /\.(ts|tsx|js|mjs|json|md|css|html)$/;
const bad = [];
function walk(dir) {
  for (const name of readdirSync(dir)) {
    if (SKIP.has(name)) continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p);
    else if (EXT.test(name) && name !== "package-lock.json") {
      readFileSync(p, "utf8").split("\n").forEach((line, i) => {
        if (line.includes(String.fromCharCode(0x2014))) bad.push(`${p}:${i + 1}`);
      });
    }
  }
}
walk(process.cwd());
if (bad.length) {
  console.error(`Em dashes found:\n${bad.join("\n")}`);
  process.exit(1);
}
console.log("No em dashes.");
