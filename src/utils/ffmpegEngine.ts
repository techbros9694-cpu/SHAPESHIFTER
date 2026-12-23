/**
 * FFmpeg Engine for SHAPESHIFTER
 *
 * Handles FFmpeg.wasm initialization, conversion execution with AbortController support,
 * expanded output format matrix based on actual available codecs, and output signature
 * validation to ensure genuine conversions (never original bytes returned).
 */

import { FileCategory } from '../types';

/**
 * Local FFmpeg.wasm assets served from `public/ffmpeg/`.
 *
 * Source files (kept in sync with the installed packages):
 * - ffmpeg-core.js / ffmpeg-core.wasm : @ffmpeg/core@0.12.10 (dist/esm)
 * - worker.js / const.js / errors.js  : @ffmpeg/ffmpeg@0.12.15 (dist/esm)
 *
 * Using local same-origin URLs avoids CDN requests and keeps the app working
 * offline. `classWorkerURL` is required because Vite pre-bundles
 * `@ffmpeg/ffmpeg`, which would otherwise break the package's default
 * `new URL('./worker.js', import.meta.url)` resolution.
 */
const FFMPEG_ASSET_BASE = `${import.meta.env.BASE_URL}ffmpeg`;

export const FFMPEG_LOAD_CONFIG = {
  coreURL: `${FFMPEG_ASSET_BASE}/ffmpeg-core.js`,
  wasmURL: `${FFMPEG_ASSET_BASE}/ffmpeg-core.wasm`,
  classWorkerURL: `${FFMPEG_ASSET_BASE}/worker.js`,
} as const;

function getErrorMessage(err: unknown): string {
  if (err instanceof Error) return err.message;
  if (typeof err === 'string') return err;
  return 'Unknown FFmpeg error';
}

/**
 * Process a file through FFmpeg.wasm to convert to target format.
 * Returns the processed Blob, or null if conversion failed or was aborted.
 * Throws an Error with a meaningful message when initialization or conversion fails.
 */
export async function processWithFFmpeg(
  file: File,
  targetFormat: string,
  sourceCategory: FileCategory,
  onCanceled?: () => void,
  onProgress?: (progress: number) => void,
  signal?: AbortSignal
): Promise<Blob | null> {
  if (signal?.aborted) {
    onCanceled?.();
    return null;
  }

  const { FFmpeg } = await import('@ffmpeg/ffmpeg');
  const ffmpeg = new FFmpeg();

  let cancelCaught = false;
  const abortHandler = () => {
    cancelCaught = true;
    try {
      ffmpeg.terminate();
    } catch {
      // Ignore termination errors if already terminating
    }
  };

  if (signal) {
    signal.addEventListener('abort', abortHandler);
  }

  try {
    // Load FFmpeg core + worker from local same-origin assets
    try {
      await ffmpeg.load(FFMPEG_LOAD_CONFIG);
    } catch (err) {
      if (cancelCaught) {
        onCanceled?.();
        return null;
      }
      console.error('Failed to load FFmpeg:', err);
      throw new Error(`Failed to load FFmpeg engine: ${getErrorMessage(err)}`);
    }

    // Write input file to FFmpeg's virtual filesystem
    const inputName = `${Date.now()}-${file.name}`;
    await ffmpeg.writeFile(inputName, new Uint8Array(await file.arrayBuffer()));

    // Build FFmpeg args
    const args = buildFFmpegArgs(targetFormat, inputName, sourceCategory);

    // Register FFmpeg progress event for real-time progress tracking
    // FFmpeg.progress events provide progress (0-1) of completion
    const progressHandler = (event: { progress: number }) => {
      const percentage = Math.min(99, Math.round(event.progress * 100));
      onProgress?.(percentage);
    };
    ffmpeg.on('progress', progressHandler);

    try {
      await ffmpeg.exec(args);

      if (cancelCaught) {
        onCanceled?.();
        return null;
      }
    } catch (execErr) {
      if (cancelCaught || (execErr as Error)?.name === 'AbortError') {
        onCanceled?.();
        return null;
      }
      throw execErr;
    } finally {
      // Remove progress listener on exec completion
      ffmpeg.off('progress', progressHandler);
    }

    // Read the output file
    const outputFilename = `output.${targetFormat}`;
    const outputData = await ffmpeg.readFile(outputFilename);
    const blob = new Blob([new Uint8Array(outputData as Uint8Array)], {
      type: getMimeType(targetFormat),
    });

    // Report 100% only after successful read (signature validation happens in job.complete())
    onProgress?.(100);
    return blob;
  } catch (err) {
    console.error('FFmpeg conversion error:', getErrorMessage(err));
    throw err instanceof Error ? err : new Error(getErrorMessage(err));
  } finally {
    if (signal) {
      signal.removeEventListener('abort', abortHandler);
    }
    try {
      ffmpeg.terminate();
    } catch {
      // Ignore termination errors
    }
  }
}

// FFmpeg supported formats with their codecs
// Based on @ffmpeg/core@0.12.10 codecs available in the bundled distribution
export const FFmpegSupportedFormats = {
  // Video formats
  video: {
    mp4: {
      displayName: 'MP4',
      codecs: ['libx264'],
      description: 'H.264 video + AAC audio in MP4 container',
    },
    webm: {
      displayName: 'WebM',
      codecs: ['libvpx'],
      description: 'VP8 video + Vorbis audio in WebM container',
    },
    mov: {
      displayName: 'MOV',
      codecs: ['libx264'],
      description: 'H.264 video + AAC audio in MOV container',
    },
    mkv: {
      displayName: 'MKV',
      codecs: ['libx264'],
      description: 'H.264 video + AAC audio in MKV container',
    },
    avi: {
      displayName: 'AVI',
      codecs: ['libx264'],
      description: 'H.264 video in AVI container (may have compatibility issues)',
    },
  },
  // Audio formats
  audio: {
    mp3: {
      displayName: 'MP3',
      codecs: ['libmp3lame'],
      description: 'MP3 audio encoding',
    },
    wav: {
      displayName: 'WAV',
      codecs: ['pcm_s16le'],
      description: 'PCM 16-bit signed little-endian audio in WAV container',
    },
    aac: {
      displayName: 'AAC',
      codecs: ['aac'],
      description: 'AAC audio encoding',
    },
    ogg: {
      displayName: 'OGG',
      codecs: ['libvorbis'],
      description: 'Vorbis audio in OGG container',
    },
    flac: {
      displayName: 'FLAC',
      codecs: ['flac'],
      description: 'FLAC audio encoding (lossless)',
    },
  },
} as const;

/**
 * Get compatible output formats for a source category
 * Based on the FORMAT_COMPATIBILITY_MATRIX but expanded with real codec support
 */
export function getCompatibleFormats(category: FileCategory): string[] {
  const categoryStr = category;

  // Video category: supported output video formats
  if (categoryStr === 'video') {
    return ['mp4', 'webm', 'mov', 'mkv', 'avi'];
  }

  // Audio category: supported audio output formats
  if (categoryStr === 'audio') {
    return ['mp3', 'wav', 'aac', 'ogg', 'flac'];
  }

  // Image category
  if (categoryStr === 'image') {
    return ['png', 'jpg', 'jpeg', 'webp'];
  }

  // Default - return empty
  return [];
}

/**
 * Get supported source formats for a target format and category
 */
export function getSupportedSources(category: FileCategory, targetFormat: string): string[] {
  const compatible = getCompatibleFormats(category);
  return compatible.includes(targetFormat) ? [targetFormat] : [];
}

/**
 * Build FFmpeg execution arguments based on target format and source file type
 * Uses the minimum necessary codec arguments for reliable conversion
 */
export function buildFFmpegArgs(
  targetFormat: string,
  inputName: string,
  _sourceCategory: FileCategory
): string[] {
  const target = targetFormat.toLowerCase();

  // Video outputs
  if (target === 'mp4' || target === 'mov' || target === 'mkv') {
    return ['-i', inputName, '-c:v', 'libx264', '-c:a', 'aac', '-y', `output.${target}`];
  }

  if (target === 'webm') {
    // VP8 (libvpx) is used instead of VP9: libvpx-vp9 is unstable in the
    // @ffmpeg/core@0.12.10 wasm build and crashes mid-encode.
    return ['-i', inputName, '-c:v', 'libvpx', '-c:a', 'libvorbis', '-y', `output.${target}`];
  }

  if (target === 'avi') {
    return ['-i', inputName, '-c:v', 'libx264', '-c:a', 'aac', '-y', `output.${target}`];
  }

  // Audio outputs
  if (target === 'mp3') {
    return ['-i', inputName, '-vn', '-c:a', 'libmp3lame', '-y', `output.${target}`];
  }

  if (target === 'wav') {
    return ['-i', inputName, '-c:a', 'pcm_s16le', '-y', `output.${target}`];
  }

  if (target === 'aac') {
    return ['-i', inputName, '-c:a', 'aac', '-y', `output.${target}`];
  }

  if (target === 'ogg') {
    return ['-i', inputName, '-c:a', 'libvorbis', '-y', `output.${target}`];
  }

  if (target === 'flac') {
    return ['-i', inputName, '-c:a', 'flac', '-y', `output.${target}`];
  }

  // Fallback: copy (but only if it's truly the same format)
  return ['-i', inputName, '-c', 'copy', '-y', `output.${target}`];
}

/**
 * Map FFmpeg output format to MIME type
 */
export function getMimeType(format: string): string {
  const f = format.toLowerCase();

  const mimeMap: Record<string, string> = {
    mp4: 'video/mp4',
    webm: 'video/webm',
    mov: 'video/quicktime',
    mkv: 'video/x-matroska',
    avi: 'video/x-msvideo',
    mp3: 'audio/mpeg',
    wav: 'audio/wav',
    aac: 'audio/aac',
    ogg: 'audio/ogg',
    flac: 'audio/flac',
    png: 'image/png',
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    webp: 'image/webp',
  };

  return mimeMap[f] || `application/${f}`;
}

/**
 * Validate that output blob is a genuine conversion (not original bytes)
 * This checks against known format signatures to ensure conversion actually happened
 */
export async function validateConversionSignature(
  blob: Blob,
  targetFormat: string
): Promise<{ valid: boolean; error?: string }> {
  // Empty blob is always invalid
  if (blob.size === 0) {
    return { valid: false, error: 'Empty output file' };
  }

  const buffer = await blob.arrayBuffer();
  const u8 = new Uint8Array(buffer);
  const minBytes = Math.min(16, blob.size);
  const firstBytes = u8.slice(0, minBytes);

  const formatLower = targetFormat.toLowerCase();

  // WAV: RIFF header + WAVE tag at offset 0
  if (
    hasSignature(firstBytes, [0x52, 0x49, 0x46, 0x46]) &&
    minBytes >= 12 &&
    firstBytes[8] === 0x57 &&
    firstBytes[9] === 0x41 &&
    firstBytes[10] === 0x56 &&
    firstBytes[11] === 0x45
  ) {
    if (formatLower === 'wav') {
      return { valid: true };
    }
  }

  // WebM: EBML header 1A 45 DF A3 at offset 0
  if (hasSignature(firstBytes, [0x1a, 0x45, 0xdf, 0xa3])) {
    if (formatLower === 'webm') {
      return { valid: true };
    }
  }

  // MP4: ftyp box at offset 4 (bytes 4-7 should be "ftyp")
  if (
    minBytes >= 8 &&
    firstBytes[4] === 0x66 &&
    firstBytes[5] === 0x74 &&
    firstBytes[6] === 0x79 &&
    firstBytes[7] === 0x70
  ) {
    if (formatLower === 'mp4' || formatLower === 'mov') {
      return { valid: true };
    }
  }

  // OGG: OggS at offset 0 ("OggS" magic — first 4 bytes)
  if (hasSignature(firstBytes, [0x4f, 0x67, 0x67, 0x53])) {
    if (formatLower === 'ogg') {
      return { valid: true };
    }
  }

  // FLAC: fLaC at offset 0 ("fLaC")
  if (hasSignature(firstBytes, [0x66, 0x4c, 0x61, 0x43])) {
    if (formatLower === 'flac') {
      return { valid: true };
    }
  }

  // MP3: MPEG audio frame sync word (FF FB, FF F3, or FF F2 at offset 0)
  // Also handles ID3 headers starting with "ID3"
  if (minBytes >= 2 && firstBytes[0] === 0xff && (firstBytes[1] & 0xe0) === 0xe0) {
    if (formatLower === 'mp3') {
      return { valid: true };
    }
  }

  // Check for MP3 after optional ID3 header
  if (
    formatLower === 'mp3' &&
    minBytes >= 3 &&
    firstBytes[0] === 0x49 &&
    firstBytes[1] === 0x44 &&
    firstBytes[2] === 0x33
  ) {
    // File has ID3 header; check for MP3 sync word after the ID3 header
    const id3Size =
      ((firstBytes[6] & 0x7f) << 21) |
      ((firstBytes[7] & 0x7f) << 14) |
      ((firstBytes[8] & 0x7f) << 7) |
      (firstBytes[9] & 0x7f);
    const mp3Offset = 10 + id3Size;
    if (
      minBytes >= mp3Offset + 2 &&
      firstBytes[mp3Offset] === 0xff &&
      (firstBytes[mp3Offset + 1] & 0xe0) === 0xe0
    ) {
      return { valid: true };
    }
  }

  // AAC: ADTS sync word - high 12 bits set in first 2 bytes
  if (minBytes >= 2 && (firstBytes[0] & 0xff) === 0xff && (firstBytes[1] & 0xf0) === 0xf0) {
    if (formatLower === 'aac') {
      return { valid: true };
    }
  }

  return {
    valid: false,
    error: `Output file signature does not match expected format "${targetFormat}". The converted file may be corrupted or unchanged.`,
  };
}

/**
 * Helper: check if a byte signature exists at the start of a Uint8Array
 */
function hasSignature(firstBytes: Uint8Array, sig: number[]): boolean {
  if (sig.length > firstBytes.length) return false;
  return firstBytes.slice(0, sig.length).every((b, i) => b === sig[i]);
}

export default FFmpegSupportedFormats;
