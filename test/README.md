# Test strategy

`npm test` runs the production build first, then executes the Node.js test suite. The suite covers public exports, input validation, image integration, file output safety, CLI parsing, and ESM/CommonJS parity.

- `npm run test:integration` runs the media/file integration cases.
- `npm run test:exports` checks the built ESM and CommonJS entry points.
- `npm run test:cli` checks CLI help and version after the build.
- `npm run lint` runs ESLint.

Video transcoding and animated-media fixtures are intentionally tracked as remaining Stage 4 work; they require portable fixture media and FFmpeg availability in CI. Android/Termux ARM64 must also be tested on a real device because hosted CI runners do not reproduce its native dependency environment.
