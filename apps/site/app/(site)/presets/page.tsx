import type { Metadata } from "next";
import { pageMeta } from "@/lib/site";
import { ReadmePage } from "@/components/readme-page";
import { readmeSections } from "@/lib/content";

export const metadata: Metadata = pageMeta("Presets and recommended models", "Pick a preset instead of choosing models: private, accuracy, hybrid or local. With the speech-to-text benchmarks behind them.", "/presets");

export default function Presets() {
  const sections = readmeSections((t) => t.startsWith("Recommended models"));
  return <ReadmePage title="Presets and models" lead="Pick a preset instead of choosing models. Here's what each one uses, and the benchmarks behind the choice." sections={sections} />;
}
