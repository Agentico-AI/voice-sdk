export const SITE_URL = "https://voicesdk.dev";
export const DEMO_URL = "https://demo.voicesdk.dev";
export const GITHUB = "https://github.com/Agentico-AI/voice-sdk";
export const NPM = "https://www.npmjs.com/package/@agentico-ai/voice-sdk";
export const AGENTICO = "https://agentico.com.au";

export const NAV = [
  { href: "/docs", label: "Docs" },
  { href: "/install", label: "Install" },
  { href: "/presets", label: "Presets" },
  { href: "/security", label: "Security" },
  { href: "/demo", label: "Demo app" },
  { href: "/changelog", label: "Changelog" },
] as const;

/** Title, description, canonical, Open Graph and Twitter for one page, so no page shows another's. */
export function pageMeta(title: string, description: string, path: string, base: string = SITE_URL) {
  const demo = base === DEMO_URL;
  const url = new URL(path, base).toString();
  const full = `${title} | ${demo ? "Voice SDK demo" : "Voice SDK"}`;
  // A page's own openGraph replaces its parent's, image included, so name the image here too.
  const images = [demo ? "/demo/opengraph-image" : "/opengraph-image"];
  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: { type: "website" as const, siteName: "Voice SDK", locale: "en_AU", url, title: full, description, images },
    twitter: { card: "summary_large_image" as const, title: full, description, images },
  };
}
