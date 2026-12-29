import type { NextConfig } from "next";
import { fileURLToPath } from "node:url";

const config: NextConfig = {
  turbopack: { root: fileURLToPath(new URL("../..", import.meta.url)) },
  async headers() {
    // The mic must be allowed for this origin (Launcha currently blocks it with microphone=()).
    return [{ source: "/:path*", headers: [{ key: "Permissions-Policy", value: "microphone=(self), camera=()" }] }];
  },
};

export default config;
