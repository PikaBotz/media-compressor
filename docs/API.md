# API reference

## `compressMedia(input, options?)`

Compresses a supported image, animated image/sticker, or video.

```js
import { compressMedia } from '@pikabotz/media-compressor';

const result = await compressMedia('./input.jpg', {
  mode: 'quality',
  output: 'file',
  filepath: './output.webp'
});
```

### Input

- `Buffer`: in-memory input; uses the direct/buffered route.
- `string`: local filesystem path.
- `URL`: a `file:` URL. Other URL protocols are not supported; remote HTTP fetching is intentionally not performed.

### Options

| Option | Type | Default | Description |
|---|---|---:|---|
| `mode` | `'quality' \| 'size'` | `'quality'` | Quality-oriented or more aggressive compression. |
| `output` | `'buffer' \| 'file'` | `'buffer'` | Return a Buffer or write a file. |
| `filepath` | `string` | — | Required with `output: 'file'`. |
| `overwrite` | `boolean` | `false` | Allow replacing an existing destination. |
| `type` | `string` | detected | Optional media category/MIME override, checked against binary detection. |
| `maxDimension` | `number` | `1920` | Maximum dimension in `size` mode. |
| `imageQuality` | `1..100` | `88` / `55` | WebP quality for `quality` / `size` mode. |
| `videoCrf` | `0..51` | `25` / `30` | H.264 CRF for `quality` / `size` mode. |
| `videoPreset` | FFmpeg preset | `medium` / `slow` | x264 encoding preset. |
| `audioBitrate` | string | `128k` / `96k` | AAC audio bitrate. |
| `ffmpegPath` | `string` | automatic | Custom FFmpeg executable. When omitted, system `ffmpeg` is preferred, then optional bundled `ffmpeg-static`. |
| `timeout` | milliseconds | `600000` | FFmpeg and file-backed Sharp-stream timeout. Direct Sharp `toBuffer()` work cannot currently be interrupted mid-operation. |
| `maxInputBytes` | positive integer or `Infinity` | `536870912` | Maximum input size (512 MiB). |
| `stream` | `true \| false \| 'auto'` | `'auto'` | Processing route selection. |
| `streamThreshold` | positive integer | `52428800` | Automatic stream threshold (50 MiB) for filesystem inputs. |
| `signal` | `AbortSignal` | — | Cancellation signal. In-flight FFmpeg and file-backed Sharp stream work can be aborted; direct Sharp work only checks before starting. |
| `onProgress` | `(progress) => void` | — | FFmpeg progress callback: `{ timeSeconds }`. Not currently emitted for Sharp image processing. |

### Streaming selection

- `stream: 'auto'`: selects the file-backed route for filesystem inputs at or above `streamThreshold`; otherwise uses the direct route.
- `stream: true`: requires a filesystem input. It never silently falls back for Buffer inputs.
- `stream: false`: forces the direct route.

For lowest memory use, combine streaming with `output: 'file'`. `output: 'buffer'` materializes the completed output in memory. A Buffer input is already resident in memory. FFmpeg path-based processing does not copy the entire video into a JavaScript Buffer.

### Result

`CompressionResult` contains:

- `output`, and either `buffer` or `filepath`.
- `processing`: actual route (`'direct'` or `'stream'`).
- `size`, `sizeBytes`, `originalSize`, `originalSizeBytes`.
- `saved`, `savedBytes`, `compression`.
- `mode`, `quality`, `type`, `format`, `category`, `original`.
- Image metadata (`width`, `height`, `animated`) when available.
- Optional `message` when the original was retained because compression was not smaller.

## `MediaCompressorError` and `ERROR_CODES`

Catch `MediaCompressorError` and branch on its `code`, not on message text:

```js
import { compressMedia, MediaCompressorError, ERROR_CODES } from '@pikabotz/media-compressor';

try {
  await compressMedia('./input.mp4');
} catch (error) {
  if (error instanceof MediaCompressorError && error.code === ERROR_CODES.INPUT_TOO_LARGE) {
    // Handle the configured input limit.
  }
  throw error;
}
```

`ERROR_CODES` exposes the stable library codes: `ABORTED`, `ENCODING_FAILED`, `EMPTY_INPUT`, `FFMPEG_NOT_FOUND`, `IMAGE_ENGINE_UNAVAILABLE`, `INPUT_NOT_FOUND`, `INPUT_READ_FAILED`, `INPUT_TOO_LARGE`, `INVALID_OPTIONS`, `STREAM_NOT_SUPPORTED`, `TIMEOUT`, `TYPE_MISMATCH`, `UNSUPPORTED_MEDIA`, and `OUTPUT_EXISTS` (`EEXIST`). Native filesystem errors may also surface with Node.js error codes.

## `getFfmpegPath(explicitPath?)`

Resolves the explicit path when provided, otherwise checks for a working system `ffmpeg` first and then a working optional `ffmpeg-static` binary. If neither is available, it returns `ffmpeg` so the eventual process launch can report a useful `FFMPEG_NOT_FOUND` error. An explicit path is checked with a bounded `-version` probe and rejected with `FFMPEG_NOT_FOUND` if it cannot run; it is never silently replaced by a fallback.
