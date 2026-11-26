import {
  compressMedia,
  MediaCompressorError,
  ERROR_CODES,
  type CompressionOptions,
  type CompressionResult
} from '@pikabotz/media-compressor';

const options: CompressionOptions = {
  output: 'file',
  filepath: './output.webp',
  stream: 'auto',
  maxInputBytes: 512 * 1024 * 1024
};

async function main(): Promise<CompressionResult> {
  try {
    return await compressMedia(new URL('./input.jpg', import.meta.url), options);
  } catch (error) {
    if (error instanceof MediaCompressorError && error.code === ERROR_CODES.INPUT_TOO_LARGE) {
      throw new Error('Input exceeds the configured limit.', { cause: error });
    }
    throw error;
  }
}

void main();
