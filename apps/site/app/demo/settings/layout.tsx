import type { Metadata } from "next";
import type { ReactNode } from "react";
import { DEMO_URL, pageMeta } from "@/lib/site";

export const metadata: Metadata = pageMeta("Settings", "Pretend studio settings: switches and dropdowns to try by voice.", "/settings", DEMO_URL);

export default function Layout({ children }: { children: ReactNode }) {
  return children;
}
