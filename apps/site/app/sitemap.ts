import type { MetadataRoute } from "next";
import { allDocs } from "@/lib/content";
import { SITE_URL } from "@/lib/site";

export default function sitemap(): MetadataRoute.Sitemap {
  const pages = ["", "/install", "/presets", "/security", "/docs", "/changelog", "/licence", "/demo"];
  return [...pages.map((p) => ({ url: `${SITE_URL}${p}` })), ...allDocs().map((d) => ({ url: `${SITE_URL}/docs/${d.slug}` }))];
}
