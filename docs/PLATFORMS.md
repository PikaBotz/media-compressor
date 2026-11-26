# Platform and installation guide

## Runtime requirements

- Node.js 20.9.0 or newer.
- A supported Sharp/libvips runtime for image processing.
- FFmpeg for video processing, selected from an explicit path, system `PATH`, or the optional `ffmpeg-static` package in that order.

## Linux and macOS

Install normally:

```sh
npm install @pikabotz/media-compressor
```

For video compression, install FFmpeg using your operating system's package manager if it is not already installed. A working system executable is preferred over the optional bundled binary.

## Android / Termux (ARM64)

Install Node.js and FFmpeg in Termux:

```sh
pkg update
pkg install nodejs ffmpeg
```

Install the package:

```sh
npm install @pikabotz/media-compressor
```

Sharp's native prebuilt binaries are not generally available for Android/Termux. The optional Sharp WebAssembly package may work in compatible multi-threaded WebAssembly environments:

```sh
npm install --cpu=wasm32 sharp @img/sharp-wasm32
```

WASM support is runtime-dependent and is not a guarantee of Sharp compatibility on every Termux/Node build. Verify image processing on the target device. Video compression can use the system FFmpeg installed by `pkg` and does not require the bundled FFmpeg binary when the system executable works.

If the CLI shim is missing, inspect npm's bin-link setting:

```sh
npm config get bin-links
npm config set bin-links true
npm rebuild --bin-links
```

## Custom FFmpeg executable

Use a custom executable when FFmpeg is outside `PATH` or when you want to select a particular build:

```sh
media-compressor input.mp4 --ffmpeg-path "/data/data/com.termux/files/usr/bin/ffmpeg" -o output.mp4
```

The equivalent API option is `ffmpegPath`. The path is probed with `-version` before use. Ensure the file is executable and that the build includes the codecs/filters your input requires.

## Resource considerations

The default input limit is 512 MiB. Set `maxInputBytes: Infinity` or `--max-input-bytes infinity` to disable it deliberately. Filesystem inputs at least 50 MiB use the automatic streaming route by default. For the lowest memory use, choose file output; Buffer output still requires the completed result to be held in memory. Video processing also needs temporary disk space.

## Support boundaries

The project targets Node.js and includes Termux as a compatibility target, but a target is not a claim that every platform/runtime combination has been verified. Check the release checklist and CI results for tested versions. Native image processing, WASM image processing, FFmpeg codecs, and animated image behavior vary by platform and build.
