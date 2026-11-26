const { compressMedia, MediaCompressorError, ERROR_CODES } = require('@pikabotz/media-compressor');

(async () => {
  try {
    const result = await compressMedia('./input.jpg', {
      output: 'file',
      filepath: './output.webp',
      stream: 'auto'
    });
    console.log(`Created ${result.filepath}; saved ${result.compression}`);
  } catch (error) {
    if (error instanceof MediaCompressorError && error.code === ERROR_CODES.UNSUPPORTED_MEDIA) {
      console.error('This file format is not supported.');
      process.exitCode = 1;
      return;
    }
    throw error;
  }
})();
