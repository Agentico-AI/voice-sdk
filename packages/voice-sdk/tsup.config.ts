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
  { entry: { voice: "src/auto.ts" }, format: ["iife"], globalName: "VoiceSDK", minify: true, target: "es2020", outExtension: () => ({ js: ".global.js" }) },
]);
