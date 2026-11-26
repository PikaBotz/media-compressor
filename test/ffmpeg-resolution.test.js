import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { getFfmpegPath, runFfmpeg } from "../src/ffmpeg.js";

 test("an invalid explicit FFmpeg path is rejected without fallback", async () => {
  await assert.rejects(
    () => getFfmpegPath("/definitely/missing/custom ffmpeg"),
    error => error.code === "FFMPEG_NOT_FOUND" && error.message.includes("custom ffmpeg")
  );
});

test("automatic FFmpeg resolution prefers a working system executable", async () => {
  const probe = spawnSync("ffmpeg", ["-version"], { stdio: "ignore", timeout: 5000, windowsHide: true });
  const resolved = await getFfmpegPath();
  if (!probe.error && probe.status === 0) assert.equal(resolved, "ffmpeg");
  else assert.equal(typeof resolved, "string");
});


test("custom FFmpeg paths are validated before encoding", async () => {
  await assert.rejects(
    () => runFfmpeg(["-version"], { ffmpegPath: "/definitely/missing/custom ffmpeg" }),
    error => error.code === "FFMPEG_NOT_FOUND" && error.message.includes("custom ffmpeg")
  );
});
