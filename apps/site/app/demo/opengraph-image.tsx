import { OG_SIZE, ogCard } from "@/lib/og";

export const alt = "Voice SDK demo app: drive a project board by voice.";
export const size = OG_SIZE;
export const contentType = "image/png";

export default function Image() {
  return ogCard("Drive this project board by voice.", "demo.voicesdk.dev");
}
