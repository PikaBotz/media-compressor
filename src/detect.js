import { fileTypeFromBuffer } from "file-type";
import { MediaCompressorError } from "./errors.js";

const SUPPORTED_IMAGES = new Set([
  "image/jpeg", "image/png", "image/webp", "image/avif",
  "image/tiff", "image/gif", "image/heic", "image/heif"
]);

export async function detectMedia(buffer) {
  const detected = await fileTypeFromBuffer(buffer);
  if (!detected) {
    throw new MediaCompressorError(
      "Could not identify the input from its binary signature.",
      "UNSUPPORTED_MEDIA"
    );
  }

  if (SUPPORTED_IMAGES.has(detected.mime)) {
    const category = detected.mime === "image/gif" ? "gif"
      : detected.mime === "image/webp" ? "sticker" : "image";
    return { ...detected, category };
  }

  if (detected.mime.startsWith("video/")) {
    return { ...detected, category: "video" };
  }

  throw new MediaCompressorError(
    `Unsupported media format: ${detected.mime}`,
    "UNSUPPORTED_MEDIA"
  );
}

export function normalizeType(type) {
  if (type == null) return null;
  if (typeof type !== "string") {
    throw new MediaCompressorError("The type option must be a string.", "INVALID_OPTIONS");
  }
  const value = type.toLowerCase().trim();
  const aliases = {
    image: "image", images: "image", jpg: "image", jpeg: "image",
    png: "image", avif: "image", tiff: "image",
    sticker: "sticker", stickers: "sticker", webp: "sticker",
    gif: "gif", video: "video", mp4: "video", webm: "video", mkv: "video"
  };
  if (aliases[value]) return aliases[value];
  if (value.startsWith("image/")) {
    if (value === "image/gif") return "gif";
    if (value === "image/webp") return "sticker";
    return "image";
  }
  if (value.startsWith("video/")) return "video";
  throw new MediaCompressorError(`Unsupported media type override: ${type}`, "INVALID_OPTIONS");
}

