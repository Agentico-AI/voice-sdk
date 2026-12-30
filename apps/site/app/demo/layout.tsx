import type { Metadata } from "next";
import type { ReactNode } from "react";
import { DEMO_URL, pageMeta } from "@/lib/site";
import { DemoShell } from "./shell";
import "./demo.css";

const meta = pageMeta(
  "Try it by voice",
  "A pretend project board you drive by voice: open pages, fill in forms, pick from dropdowns, move sliders and click Generate. Free in your browser.",
  "/",
  DEMO_URL,
);

export const metadata: Metadata = { ...meta, title: { absolute: "Voice SDK demo app", template: "%s | Voice SDK demo" } };

export default function DemoLayout({ children }: { children: ReactNode }) {
  return <DemoShell>{children}</DemoShell>;
}
