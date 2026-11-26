# @pikabotz/media-compressor

A Node.js media compression library for images, animated images, WebP stickers and videos.

## Features

- Image compression to WebP using Sharp.
- Animated GIF/WebP processing where supported by Sharp.
- Video compression to H.264/AAC MP4 using FFmpeg.
- Quality and size-oriented presets.
- Buffer and file-path input.
- Buffer and file output.
- Compression statistics and source metadata.
- FFmpeg-first video compression: custom executable, then system FFmpeg, then optional bundled `ffmpeg-static` fallback.
- Optional Sharp WebAssembly runtime for supported multi-threaded Wasm environments.
- ESM and CommonJS entry points.

## Requirements

- Node.js 20.9.0 or newer (required by current Sharp releases).
- For video compression, provide FFmpeg through `ffmpegPath`, install it on `PATH`, or allow the optional `ffmpeg-static` fallback.
- Sharp's supported platform binaries must be available for image processing.

`ffmpeg-static` and `@img/sharp-wasm32` are optional dependencies. A working system FFmpeg is preferred, so users who already have FFmpeg on `PATH` do not need the bundled executable at runtime. If the optional FFmpeg package is omitted, provide a system or custom FFmpeg executable.

### Android / Termux

Sharp does not publish a native Android ARM64 binary. Try the Sharp WebAssembly target:

```bash
npm install --cpu=wasm32 sharp @img/sharp-wasm32
```

This requires a runtime with multi-threaded WebAssembly via Workers. Sharp WASM does not support browser use, single-threaded environments, native text rendering or tile-based output. Video compression uses system FFmpeg installed through `pkg` when available; this avoids relying on the bundled binary on Termux.

If npm does not create command shims in `node_modules/.bin`, check `npm config get bin-links`. Set it to `true` and rebuild links:

```bash
npm config set bin-links true
npm rebuild --bin-links
```

## Installation

```bash
npm install @pikabotz/media-compressor
```

## ESM

```js
import { compressMedia } from "@pikabotz/media-compressor";

const result = await compressMedia("./photo.jpg", {
  mode: "quality",
  output: "buffer"
});

console.log(result.compression);
console.log(result.buffer);
```

## CommonJS

```js
const { compressMedia } = require("@pikabotz/media-compressor");

async function main() {
  const result = await compressMedia("./photo.jpg", {
    mode: "size",
    output: "file",
    filepath: "./photo-compressed.webp"
  });
  console.log(result.saved);
}

main().catch(console.error);
```

## API

See the complete [API reference](./docs/API.md), [CLI reference](./docs/CLI.md), and [platform guide](./docs/PLATFORMS.md) for all options and limitations.

### `compressMedia(input, options)`

`input` may be a `Buffer`, a filesystem path, or a `file:` URL.

| Option | Type | Default | Description |
|---|---|---|---|
| `mode` | `"quality" \| "size"` | `"quality"` | Selects the compression preset. |
| `output` | `"buffer" \| "file"` | `"buffer"` | Selects the result destination. |
| `filepath` | `string` | — | Required when `output` is `"file"`. |
| `overwrite` | `boolean` | `false` | Allow replacing an existing output file. |
| `type` | `string` | detected | Optional media category/type override; must match detected media. |
| `maxDimension` | `number` | `1920` | Maximum image/video dimension used in size mode. |
| `imageQuality` | `1..100` | mode-dependent | WebP image quality. |
| `videoCrf` | `0..51` | mode-dependent | H.264 CRF. |
| `videoPreset` | `string` | mode-dependent | FFmpeg x264 preset. |
| `audioBitrate` | `string` | mode-dependent | Video audio bitrate, e.g. `"128k"`. |
| `ffmpegPath` | `string` | auto | Explicit FFmpeg executable path. |
| `timeout` | `number` | `600000` | FFmpeg timeout in milliseconds. |
| `maxInputBytes` | `number` | `536870912` (512 MiB) | Reject inputs larger than this limit before processing. Set to `Infinity` to disable. |
| `stream` | `"auto" \| true \| false` | `"auto"` | Automatically stream large filesystem inputs, require streaming, or force buffered processing. |
| `streamThreshold` | `number` | `52428800` (50 MiB) | Input-size threshold for automatic streaming. |
| `signal` | `AbortSignal` | — | Cancels FFmpeg and streaming image processing. |
| `onProgress` | `function` | — | Receives FFmpeg elapsed-time updates. |

### Result

The result contains `buffer` for buffer output or `filepath` for file output, plus:

- `size`, `sizeBytes`
- `originalSize`, `originalSizeBytes`
- `saved`, `savedBytes`
- `compression`
- `mode`, `quality`, `processing` (`"stream"` or `"direct"`)
- `type`, `format`, `category`
- `original` metadata
- `width`, `height`, `animated` when available
- `message` when the original file is retained

### Errors

Errors are instances of `MediaCompressorError` and expose a stable `code`:

- `INVALID_OPTIONS`
- `INPUT_NOT_FOUND`
- `INPUT_READ_FAILED`
- `UNSUPPORTED_MEDIA`
- `TYPE_MISMATCH`
- `EMPTY_INPUT`
- `FFMPEG_NOT_FOUND`
- `ENCODING_FAILED`
- `TIMEOUT`
- `ABORTED`
- `INPUT_TOO_LARGE`
- `STREAM_NOT_SUPPORTED`

## FFmpeg behavior

Video encoding uses FFmpeg as its primary video engine. Executable selection order is: an explicitly configured `ffmpegPath`, a working system `ffmpeg` found on `PATH`, then the optional `ffmpeg-static` bundled binary. This prioritizes an existing system installation (including Termux) and avoids using the bundled copy when a working system FFmpeg is already available.

You can configure a custom executable in the API with `ffmpegPath: '/custom/path/to/ffmpeg'` or in the CLI with `--ffmpeg-path '/custom/path/to/ffmpeg'`. Custom paths are passed directly to the process launcher (not through a shell), so paths containing spaces are supported. An invalid explicit path produces an error rather than silently falling back to another binary. The package does not download executables at runtime; `ffmpeg-static` is an optional install-time fallback.

```bash
media-compressor input.mp4 -o output.mp4 --ffmpeg-path "/data/local/bin/ffmpeg"
```

```js
const result = await compressMedia('input.mp4', {
  output: 'file',
  filepath: 'output.mp4',
  ffmpegPath: '/data/local/bin/ffmpeg'
});
```

## Important format notes

- Image outputs are WebP unless the original is retained because the WebP result is not smaller.
- Video outputs are MP4/H.264/AAC unless the original is retained because compression does not reduce size.
- Animated image behavior depends on the formats and animation support of the installed Sharp/libvips build. Always test representative GIF/WebP files before production use.
- The default processing path is automatic: filesystem inputs at or above `streamThreshold` use streaming, while smaller files and Buffer inputs use buffered processing. See the streaming section below. `maxInputBytes` defaults to 512 MiB. Set it to `Infinity` to disable the guard, or lower it on memory-constrained devices. Video compression may require temporary disk space.

## Development

```bash
npm install
npm test
npm run build
npm pack --dry-run
```

## Release readiness

Publishing is intentionally gated. Complete [`RELEASE-CHECKLIST.md`](./RELEASE-CHECKLIST.md), verify the exact tarball and CI results, and obtain explicit maintainer approval before publishing. The GitHub publish workflow requires npm Trusted Publishing to be configured for the exact repository and workflow. No release is authorized by completing the checklist alone.

## License

MIT

## Command-line interface

The package also installs the `media-compressor` executable:

```bash
npx @pikabotz/media-compressor photo.jpg
media-compressor input.mp4 --output compressed.mp4 --mode size
media-compressor photo.jpg --quality 75 --max-dimension 1280
media-compressor first.jpg second.png --out-dir ./compressed --json
media-compressor large-video.mp4 --stream true --out-dir ./compressed
```

By default, each output is written beside its input as `<name>.compressed.<format>`. Existing outputs are protected: use `--overwrite` to replace them. Use `--output` to choose an exact output filename for a single input, or `--out-dir` for batch processing. Batch failures are reported per file and produce a non-zero exit code.

Run `media-compressor --help` for all options. See the [CLI reference](./docs/CLI.md). Useful flags include `--stream auto|true|false`, `--stream-threshold <bytes>`, `--mode quality|size`, `--quality 1-100`, `--max-dimension <px>`, `--crf 0-51`, `--preset <name>`, `--audio-bitrate <rate>`, `--ffmpeg-path <path>`, `--timeout <ms>`, `--max-input-bytes <n|infinity>`, `--json`, and `--quiet`.

The CLI uses the same `compressMedia()` implementation and optional FFmpeg setup as the JavaScript API. It requires a Node.js environment; it is not a standalone Android binary.

## Production testing status

The project tracks its release gates in [`CHANGELOG.md`](./CHANGELOG.md#production-release-roadmap--living-checklist). Revisit that checklist before each development stage; publishing is explicitly deferred until all stages and final user approval. Run `npm test`, `npm run lint`, `npm run test:cli`, and `npm pack --dry-run` before considering a release candidate. Stage 4 still requires green cross-platform CI, real FFmpeg/video and animated-media tests, and a real Android/Termux ARM64 run.


### Automatic and forced streaming

Filesystem inputs can use the stream-based processing path. By default, `stream: "auto"` selects it when the input is at least 50 MiB; smaller files use the existing buffered path. The threshold is configurable. The default output is still a Buffer for backward compatibility, so the compressed result will occupy memory; choose file output when you want the lowest-memory path.

```js
// Automatic selection (default); output can be a Buffer or a file
await compressMedia("./large-video.mp4");
await compressMedia("./large-video.mp4", { output: "file", filepath: "./out.mp4" });

// Require streaming; throws STREAM_NOT_SUPPORTED if the input/output shape cannot stream
await compressMedia("./large-video.mp4", { output: "file", filepath: "./out.mp4", stream: true });

// Force the existing buffered path
await compressMedia("./photo.jpg", { output: "file", filepath: "./out.webp", stream: false });
```

`stream: "auto"` (default), `true`, and `false` are supported. Automatic streaming applies to local filesystem paths/file URLs when the input meets `streamThreshold` (default 50 MiB). Buffer inputs always use the buffered path. When `output: "buffer"` is used, the completed result is materialized in memory (and an original-file fallback may load the original); use `output: "file"` for the lowest-memory option. `stream: true` does not silently fall back: it throws `STREAM_NOT_SUPPORTED` for Buffer inputs. Video streaming passes the source file directly to FFmpeg; image streaming uses Sharp's stream interface. Temporary outputs are committed only after successful processing. Streaming avoids buffering the entire input in JavaScript, but codecs and native/WASM engines may still allocate their own memory.

CLI equivalents: `--stream auto|true|false` and `--stream-threshold <bytes>`. To process files larger than the 512 MiB safety limit, set `--max-input-bytes infinity` (or configure `maxInputBytes: Infinity` in the API).


## API reference

See [docs/API.md](./docs/API.md) for the complete option reference, return shape, streaming behaviour, stable error codes, and ESM/CommonJS/TypeScript examples.

### CommonJS

```js
const { compressMedia } = require("@pikabotz/media-compressor");
const result = await compressMedia("./input.jpg", { output: "file", filepath: "./output.webp" });
```
