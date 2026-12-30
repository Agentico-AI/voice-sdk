import type { Metadata } from "next";
import type { ReactNode } from "react";
import { DEMO_URL, pageMeta } from "@/lib/site";

export const metadata: Metadata = pageMeta("Clients", "A pretend client list you can add to and remove from by voice, with a confirm step before anything is deleted.", "/clients", DEMO_URL);

export default function Layout({ children }: { children: ReactNode }) {
  return children;
}
