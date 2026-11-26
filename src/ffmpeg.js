import { spawn, spawnSync } from "node:child_process";
import { MediaCompressorError } from "./errors.js";

function canRun(executable) {
  if (typeof executable !== "string" || !executable.trim()) return false;
  const result = spawnSync(executable, ["-version"], {
    encoding: "utf8",
    stdio: "ignore",
    timeout: 5000,
    windowsHide: true
  });
  return !result.error && result.status === 0;
}

/**
 * Resolve FFmpeg in this order: explicit path, system PATH, bundled ffmpeg-static.
 * An explicit path is returned as-is so a bad user override fails clearly rather
 * than silently selecting a different executable.
 */
export async function getFfmpegPath(explicitPath) {
  if (explicitPath !== undefined && explicitPath !== null) {
    if (typeof explicitPath !== "string" || !explicitPath.trim()) {
      throw new MediaCompressorError("ffmpegPath must be a non-empty executable path.", "INVALID_OPTIONS");
    }
    const candidate = explicitPath.trim();
    if (!canRun(candidate)) {
      throw new MediaCompressorError(`The configured FFmpeg executable could not be started: ${candidate}. Check that the path exists, is executable, and runs FFmpeg.`, "FFMPEG_NOT_FOUND");
    }
    return candidate;
  }

  if (canRun("ffmpeg")) return "ffmpeg";

  // Only use the bundled binary when a working system executable is absent.
  try {
    const mod = await import("ffmpeg-static");
    const candidate = mod.default ?? mod;
    if (typeof candidate === "string" && candidate.length && canRun(candidate)) return candidate;
  } catch { /* Optional bundled binary unavailable or unsupported on this platform. */ }

  // Keep a predictable executable name so runFfmpeg can produce the final,
  // actionable ENOENT diagnostic (and so getFfmpegPath remains backwards-compatible).
  return "ffmpeg";
}

export async function runFfmpeg(args, { ffmpegPath, timeout = 600000, signal, onProgress } = {}) {
  const executable = await getFfmpegPath(ffmpegPath);
  return new Promise((resolve, reject) => {
    let child;
    try { child = spawn(executable, args, { stdio: ["ignore", "ignore", "pipe"], windowsHide: true }); }
    catch (error) { reject(new MediaCompressorError(`Unable to start FFmpeg (${executable}): ${error.message}`, "FFMPEG_NOT_FOUND", { cause: error })); return; }
    let stderr = "";
    let settled = false;
    const finish = error => {
      if (settled) return;
      settled = true; clearTimeout(timer); signal?.removeEventListener("abort", abort);
      if (error) reject(error); else resolve();
    };
    const abort = () => { child.kill("SIGKILL"); finish(new MediaCompressorError("Compression was aborted.", "ABORTED")); };
    const timer = setTimeout(() => { child.kill("SIGKILL"); finish(new MediaCompressorError("FFmpeg processing timed out.", "TIMEOUT")); }, timeout);
    timer.unref?.();
    if (signal?.aborted) { abort(); return; }
    signal?.addEventListener("abort", abort, { once: true });
    child.stderr?.setEncoding("utf8");
    child.stderr?.on("data", chunk => {
      stderr = (stderr + chunk).slice(-12000);
      const match = chunk.match(/time=(\d{2}):(\d{2}):(\d{2}(?:\.\d+)?)/);
      if (match && onProgress) {
        try { onProgress({ timeSeconds: Number(match[1]) * 3600 + Number(match[2]) * 60 + Number(match[3]) }); }
        catch { /* Progress observers must not crash the child-process event loop. */ }
      }
    });
    child.on("error", error => finish(new MediaCompressorError(`Unable to start FFmpeg (${executable}). Install FFmpeg on your system, provide ffmpegPath/--ffmpeg-path, or use the optional bundled fallback if your platform is supported. ${error.message}`, "FFMPEG_NOT_FOUND", { cause: error })));
    child.on("close", code => code === 0 ? finish() : finish(new MediaCompressorError(`FFmpeg exited with code ${code}. ${stderr.trim()}`, code === null ? "FFMPEG_NOT_FOUND" : "ENCODING_FAILED")));
  });
}
