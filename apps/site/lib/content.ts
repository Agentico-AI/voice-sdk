import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { Marked, type Tokens } from "marked";

/**
 * Everything on the docs, install, presets, changelog and licence pages comes from the repo's own
 * files (README.md, docs/*.md, the package CHANGELOG and LICENSE), read at build time. Nothing is
 * copied by hand, so the site can't drift from the README.
 */

export const REPO = "https://github.com/Agentico-AI/voice-sdk";
export const NPM = "https://www.npmjs.com/package/@agentico-ai/voice-sdk";

function repoRoot(): string {
  // `next build` runs in apps/site; tests and tools may run from the repo root.
  // These files are read while pages are prerendered, so the bundler needn't trace them.
  const cwd = process.cwd();
  for (const dir of [resolve(/*turbopackIgnore: true*/ cwd, "../.."), cwd, resolve(/*turbopackIgnore: true*/ cwd, "..")]) {
    if (existsSync(join(/*turbopackIgnore: true*/ dir, "README.md")) && existsSync(join(/*turbopackIgnore: true*/ dir, "packages", "voice-sdk"))) return dir;
  }
  throw new Error("Can't find the repo root (README.md and packages/voice-sdk).");
}

const read = (...parts: string[]) => readFileSync(join(/*turbopackIgnore: true*/ repoRoot(), ...parts), "utf8").replace(/\r\n/g, "\n");

export function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/[`*_]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

/** Links in the README are relative to the repo. Point them at the site or GitHub. */
function rewriteHref(href: string): string {
  if (/^(https?:|mailto:|#|\/)/.test(href)) return href;
  const path = href.replace(/^(\.\.?\/)+/, "");
  if (path === "LICENSE") return "/licence";
  if (path === "packages/voice-sdk/CHANGELOG.md") return "/changelog";
  return `${REPO}/blob/main/${path}`;
}

const escapeHtml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

function makeMarked() {
  const seen = new Map<string, number>();
  const m = new Marked({ gfm: true });
  m.use({
    renderer: {
      heading(this: { parser: { parseInline: (t: Tokens.Generic[]) => string } }, { tokens, depth, text }: Tokens.Heading) {
        let id = slugify(text);
        const n = seen.get(id) ?? 0;
        seen.set(id, n + 1);
        if (n) id = `${id}-${n}`;
        const inner = this.parser.parseInline(tokens);
        return `<h${depth} id="${id}"><a class="anchor" href="#${id}" aria-label="Link to this section"></a>${inner}</h${depth}>\n`;
      },
      link(this: { parser: { parseInline: (t: Tokens.Generic[]) => string } }, { href, title, tokens }: Tokens.Link) {
        const url = rewriteHref(href);
        const external = /^https?:/.test(url);
        const inner = this.parser.parseInline(tokens);
        return `<a href="${escapeHtml(url)}"${title ? ` title="${escapeHtml(title)}"` : ""}${external ? ' rel="noopener"' : ""}>${inner}</a>`;
      },
      code({ text, lang }: Tokens.Code) {
        const l = (lang ?? "").trim().split(/\s/)[0] || "text";
        return `<figure class="code" data-lang="${escapeHtml(l)}"><pre><code class="language-${escapeHtml(l)}">${escapeHtml(text)}</code></pre></figure>\n`;
      },
      table(this: unknown, token: Tokens.Table) {
        const cell = (c: Tokens.TableCell, tag: "th" | "td") => `<${tag}${c.align ? ` style="text-align:${c.align}"` : ""}>${m.parseInline(c.text) as string}</${tag}>`;
        const head = `<tr>${token.header.map((c) => cell(c, "th")).join("")}</tr>`;
        const body = token.rows.map((r) => `<tr>${r.map((c) => cell(c, "td")).join("")}</tr>`).join("");
        return `<div class="table-wrap" tabindex="0" role="region" aria-label="Table"><table><thead>${head}</thead><tbody>${body}</tbody></table></div>\n`;
      },
    },
  });
  return m;
}

export function renderMarkdown(md: string): string {
  return makeMarked().parse(md, { async: false }) as string;
}

/** Plain text for meta descriptions: the first paragraph, without markdown. */
export function summary(md: string, max = 180): string {
  const para = md
    .split(/\n\n+/)
    .map((p) => p.trim())
    .find((p) => p && !p.startsWith("#") && !p.startsWith("|") && !p.startsWith("```") && !p.startsWith(">") && !p.startsWith("[!["));
  const text = (para ?? "")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/[`*_]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  return text.length > max ? `${text.slice(0, max - 1).replace(/\s+\S*$/, "")}...` : text;
}

export interface Section {
  title: string;
  slug: string;
  markdown: string;
  source: string;
}

/** Split markdown into its level-2 sections, ignoring ## inside code fences. */
export function splitSections(md: string, source: string): { intro: string; sections: Section[] } {
  const lines = md.split("\n");
  let fence = false;
  const sections: Section[] = [];
  const intro: string[] = [];
  let current: Section | undefined;
  for (const line of lines) {
    if (/^(```|~~~)/.test(line.trim())) fence = !fence;
    const h2 = !fence && /^## (.+)$/.exec(line);
    if (h2) {
      current = { title: h2[1]!.trim(), slug: slugify(h2[1]!), markdown: "", source };
      sections.push(current);
      continue;
    }
    if (current) current.markdown += `${line}\n`;
    else intro.push(line);
  }
  for (const s of sections) s.markdown = s.markdown.trim();
  return { intro: intro.join("\n").trim(), sections };
}

export function readme() {
  const { intro, sections } = splitSections(read("README.md"), "README.md");
  // The intro without the title and badge line.
  const body = intro
    .split("\n")
    .filter((l) => !l.startsWith("# ") && !l.startsWith("[!["))
    .join("\n")
    .trim();
  return { intro: body, sections };
}

/** Find README sections by title, so pages pick what they show without copying it. */
export function readmeSections(match: (title: string) => boolean): Section[] {
  return readme().sections.filter((s) => match(s.title));
}

export interface Doc {
  slug: string;
  title: string;
  markdown: string;
  source: string;
}

/**
 * Extra docs in docs/*.md. Only files whose first line is `<!-- site -->` are published, so
 * internal notes like the launch plan stay off the site.
 */
export function extraDocs(): Doc[] {
  const dir = join(/*turbopackIgnore: true*/ repoRoot(), "docs");
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((f) => f.endsWith(".md"))
    .sort()
    .flatMap((f) => {
      const raw = read("docs", f);
      if (!raw.startsWith("<!-- site -->")) return [];
      const md = raw.replace(/^<!-- site -->\n/, "");
      const title = /^# (.+)$/m.exec(md)?.[1]?.trim() ?? f.replace(/\.md$/, "");
      return [{ slug: f.replace(/\.md$/, ""), title, markdown: md.replace(/^# .+\n/m, "").trim(), source: `docs/${f}` }];
    });
}

/** Every docs page: the README's sections in order, then the extra docs. */
export function allDocs(): Doc[] {
  return [...readme().sections.map((s) => ({ slug: s.slug, title: s.title, markdown: s.markdown, source: s.source })), ...extraDocs()];
}

export interface Release {
  version: string;
  slug: string;
  markdown: string;
}

export function changelog(): Release[] {
  const { sections } = splitSections(read("packages", "voice-sdk", "CHANGELOG.md"), "CHANGELOG.md");
  return sections.map((s) => ({ version: s.title, slug: slugify(s.title), markdown: s.markdown }));
}

export function licence(): string {
  return read("LICENSE");
}

export function packageVersion(): string {
  return (JSON.parse(read("packages", "voice-sdk", "package.json")) as { version: string }).version;
}
