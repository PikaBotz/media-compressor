# Command-line reference

The package installs `media-compressor` as a Node.js command. It is not a standalone native executable.

## Usage

```sh
media-compressor <input...> [options]
```

Examples:

```sh
media-compressor photo.jpg
media-compressor input.mp4 -o compressed.mp4 --mode size
media-compressor first.jpg second.png --out-dir ./compressed --quality 75
media-compressor large-video.mp4 --stream true --out-dir ./compressed
media-compressor input.mp4 --ffmpeg-path "/opt/tools/ffmpeg" -o output.mp4
media-compressor input.mp4 --json
```

## Options

| Option | Description |
|---|---|
| `-o, --output <file>` | Exact output filename; one input only. |
| `--out-dir <directory>` | Output directory, especially for batches. |
| `--mode <quality\|size>` | Compression strategy. Default: `quality`. |
| `-q, --quality <1-100>` | WebP image quality. |
| `--max-dimension <px>` | Maximum image/video dimension for size mode. |
| `--crf <0-51>` | H.264 constant-rate factor. |
| `--preset <name>` | FFmpeg encoder preset. |
| `--audio-bitrate <rate>` | Audio bitrate, for example `128k`. |
| `--type <type>` | Explicit media category. |
| `--ffmpeg-path <path>` | Explicit FFmpeg executable; takes precedence over automatic detection. |
| `--timeout <ms>` | FFmpeg timeout. Default: `600000`. |
| `--max-input-bytes <n\|infinity>` | Input-size limit. Default: 512 MiB. |
| `--stream <auto\|true\|false>` | Processing route. Default: `auto`. |
| `--stream-threshold <bytes>` | Automatic streaming threshold. Default: 50 MiB. |
| `--json` | Print machine-readable result records. |
| `--overwrite` | Replace existing output files. |
| `--quiet` | Suppress successful summary output. |
| `-h, --help` | Show built-in help. |
| `-v, --version` | Print package version. |

A batch writes each output as `<input-name>.compressed.<format>`. Existing files are protected by default. Batch failures are reported per input and cause a non-zero exit code. Duplicate output destinations within one batch are rejected.

## FFmpeg resolution

For video compression, executable selection is:

1. `--ffmpeg-path` when supplied.
2. A working `ffmpeg` executable found on `PATH`.
3. The optional `ffmpeg-static` package binary.

An invalid explicit path fails clearly; it does not silently fall back. Paths with spaces are supported. The process is started without shell interpolation.

## Exit status

- `0`: all requested inputs completed.
- `1`: one or more input operations failed.
- `2`: command-line usage or argument error.
