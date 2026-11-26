import { compressMedia } from "@pikabotz/media-compressor";

const result = await compressMedia("./input.jpg", {
  mode: "quality",
  output: "file",
  filepath: "./output.webp"
});

console.log(`Saved ${result.saved} (${result.compression})`);
