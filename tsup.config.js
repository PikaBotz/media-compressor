import { defineConfig } from "tsup";

export default defineConfig({
  entry: ["src/index.js"],
  format: ["esm", "cjs"],
  outDir: "dist",
  dts: false,
  sourcemap: true,
  clean: true,
  splitting: false,
  target: "node20",
  platform: "node",
  external: ["sharp", "ffmpeg-static"],
  outExtension({ format }) { return { js: format === "cjs" ? ".cjs" : ".js" }; }
});
