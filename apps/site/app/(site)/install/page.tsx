import type { Metadata } from "next";
import { pageMeta } from "@/lib/site";
import { ReadmePage } from "@/components/readme-page";
import { readmeSections } from "@/lib/content";

export const metadata: Metadata = pageMeta("Install and quickstart", "Add Voice SDK with one script tag, in React with <VoiceButton>, or in Next.js with a voiceRoutes server route.", "/install");

const WANT = [/^Quickstart: no server/, /^Quickstart with your server/, /^Any frontend/, /^Imports/, /^Browser support/];

export default function Install() {
  const all = readmeSections(() => true);
  const sections = WANT.flatMap((re) => all.filter((s) => re.test(s.title)));
  return <ReadmePage title="Install and quickstart" lead="One script tag with no server, a React button, or a Next.js route for the best accuracy." sections={sections} />;
}
