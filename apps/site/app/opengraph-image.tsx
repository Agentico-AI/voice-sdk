import { OG_SIZE, ogCard } from "@/lib/og";

export const alt = "Voice SDK: say it, and your web app does it.";
export const size = OG_SIZE;
export const contentType = "image/png";

export default function Image() {
  return ogCard("Say it, and your web app does it.", "Voice navigation and form filling. MIT licensed.");
}
