import type { Metadata } from "next";
import { ReadmePage } from "@/components/readme-page";
import { readmeSections } from "@/lib/content";

export const metadata: Metadata = {
  title: "Presets and recommended models",
  description: "Pick a preset instead of choosing models: private, accuracy, hybrid or local. With the speech-to-text benchmarks behind them.",
  alternates: { canonical: "/presets" },
};

export default function Presets() {
  const sections = readmeSections((t) => t.startsWith("Recommended models"));
  return <ReadmePage title="Presets and models" lead="Pick a preset instead of choosing models. Here's what each one uses, and the benchmarks behind the choice." sections={sections} />;
}
