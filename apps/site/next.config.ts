import type { NextConfig } from "next";
import { fileURLToPath } from "node:url";

const DEMO_HOST = "demo.voicesdk.dev";

const config: NextConfig = {
  turbopack: { root: fileURLToPath(new URL("../..", import.meta.url)) },
  poweredByHeader: false,
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          // The mic has to be allowed for this origin, or voice can't listen.
          { key: "Permissions-Policy", value: "microphone=(self), camera=(), geolocation=()" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Frame-Options", value: "DENY" },
        ],
      },
    ];
  },
  async rewrites() {
    // demo.voicesdk.dev serves the demo app at its root: / is /demo, /clients is /demo/clients.
    const host = [{ type: "host" as const, value: DEMO_HOST }];
    return {
      beforeFiles: [
        { source: "/", has: host, destination: "/demo" },
        { source: "/:path((?!demo|api|_next|icon|apple-icon|opengraph-image|twitter-image|favicon|robots|sitemap).+)", has: host, destination: "/demo/:path" },
      ],
    };
  },
};

export default config;
