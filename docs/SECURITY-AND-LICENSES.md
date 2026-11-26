# Security, dependency and licensing notes

## File and process safety

- Filesystem inputs are resolved to local paths and checked as regular files before processing. File URLs are converted with Node.js `fileURLToPath`; remote HTTP(S) URLs are not fetched.
- FFmpeg is launched with `child_process.spawn(executable, args)` and no shell. Input/output paths are passed as individual arguments, not interpolated into a shell command.
- Temporary work files are created inside unique directories under the operating system temporary directory. Temporary directories are removed after success or failure.
- CLI output is staged in a unique sibling file and then committed. The default path refuses existing destinations; `--overwrite` replaces the destination entry rather than opening and writing through a destination symlink.
- Batch invocations reject two inputs that resolve to the same output path, even when `--overwrite` is enabled.
- `--ffmpeg-path` / `ffmpegPath` selects an executable to run. Only set it to a binary you trust. Media decoders process attacker-controlled binary input; keep Node.js, Sharp, FFmpeg and the operating system patched.

These controls reduce common path and shell-injection risks; they do not make processing untrusted media risk-free. Applications processing files from untrusted users should also isolate the process with OS/container permissions and resource limits.

## Runtime dependencies and licenses

The package itself is MIT-licensed. Runtime dependencies and their distributed native components have their own licenses; the package's MIT license does not relicense them.

| Dependency | Role | License / note |
| --- | --- | --- |
| `file-type` | Media signature detection | MIT. The declared range is `^21.0.0`; verify the resolved version and its dependency licenses at release time. |
| `sharp` | Image processing API | Apache-2.0; its platform-specific libvips components include LGPL-licensed components. |
| `@img/sharp-wasm32` (optional) | WebAssembly Sharp runtime | Apache-2.0, LGPL-3.0-or-later and MIT components. |
| `ffmpeg-static` (optional) | Downloads a platform-specific FFmpeg binary during installation | Package metadata declares GPL-3.0-or-later. The actual FFmpeg binary and enabled codecs must be reviewed against the exact binary release's license notices before redistribution. |

`ffmpeg-static` is an optional fallback, but npm normally installs optional dependencies when supported. Its install process downloads a platform-specific executable. Runtime selection prefers a working system `ffmpeg` on `PATH`, so the bundled executable is not launched when a system copy is available. If you do not want the bundled dependency downloaded at install time, omit optional dependencies and provide a trusted system `ffmpeg` executable through `PATH` or `ffmpegPath`. Note that omitting all optional dependencies also omits the optional Sharp WASM runtime; install/configure the desired image runtime separately where needed.

FFmpeg's license can depend on the enabled external libraries and build configuration. In particular, enabling GPL components such as x264 changes the applicable licensing obligations. See the [FFmpeg license information](https://ffmpeg.org/legal.html) and the [FFmpeg license file](https://github.com/FFmpeg/FFmpeg/blob/master/LICENSE.md). The `ffmpeg-static` package declares GPL-3.0-or-later; do not assume its binary is LGPL-only.

This is a dependency inventory, not legal advice or a complete software bill of materials. Before redistribution or commercial bundling, inspect the exact installed dependency tree, package notices, binary build configuration and source-offer obligations. Re-run license and vulnerability scans against the resolved lockfile before every release.

## Supply-chain and release controls

- The package currently has no committed lockfile, so installs are not yet fully reproducible. A lockfile and clean `npm ci` verification remain release blockers.
- The CI workflow has read-only repository permissions. The npm publish workflow uses a separate OIDC permission scope and a protected `npm-publish` environment; configure required reviewers for that environment before enabling release publishing.
- npm trusted publishing requires a matching repository URL in `package.json` and an npm-side trusted-publisher configuration for the exact GitHub repository and workflow. Those values must be supplied and verified before Stage 8; do not invent repository metadata.
