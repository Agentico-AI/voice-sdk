import type { Metadata } from "next";
import type { ReactNode } from "react";
import { DEMO_URL, pageMeta } from "@/lib/site";

export const metadata: Metadata = pageMeta("New project", "Fill in a pretend project brief by voice: name, client, budget, urgency, then Generate.", "/new", DEMO_URL);

export default function Layout({ children }: { children: ReactNode }) {
  return children;
}
