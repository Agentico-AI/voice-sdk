import { defineConfig } from "tsup";

export default defineConfig([
  {
    // splitting keeps the React launcher small: the core is a separate chunk loaded by import() on first press.
    entry: ["src/index.ts", "src/auto.ts", "src/react.tsx", "src/next.ts"],
    format: ["esm", "cjs"],
    dts: true,
    clean: true,
    splitting: true,
    target: "es2022",
    sourcemap: true,
    external: ["react", "react/jsx-runtime", "ai", "zod"],
  },
  // The local speech worker: a plain ES module file next to the other files, loaded with new Worker(url).
  { entry: { "local-worker": "src/local-worker.ts", "tinyasr-worker": "src/tinyasr-worker.ts" }, format: ["esm"], target: "es2022", sourcemap: true },
  { entry: { voice: "src/auto.ts" }, format: ["iife"], globalName: "VoiceSDK", minify: true, esbuildOptions: (o) => void (o.charset = "ascii"), target: "es2020", outExtension: () => ({ js: ".global.js" }) },
]);
