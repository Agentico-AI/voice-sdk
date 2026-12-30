import type { Metadata } from "next";
import type { ReactNode } from "react";
import { DemoShell } from "./shell";
import "./demo.css";

export const metadata: Metadata = {
  title: { default: "Demo app", template: "%s | Voice SDK demo" },
  description: "A pretend project board you drive by voice: open pages, fill in forms, pick from dropdowns, move sliders and click Generate. Free in your browser.",
  alternates: { canonical: "/demo" },
};

export default function DemoLayout({ children }: { children: ReactNode }) {
  return <DemoShell>{children}</DemoShell>;
}
