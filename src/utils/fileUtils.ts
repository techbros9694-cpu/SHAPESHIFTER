/**
 * File utility functions for SHAPESHIFTER
 */

import { FileInfo, FileCategory, CategoryConfig } from '../types';
import { categoryIcons } from './categoryIcons';

/**
 * Generate a unique ID for a file
 */
export function generateFileId(): string {
  return `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
}

/**
 * Build the output file name: keep the original base name and replace only the extension.
 */
export function getOutputFileName(originalName: string, targetFormat: string): string {
  const format = targetFormat.toLowerCase().replace(/^\./, '');
  const lastDot = originalName.lastIndexOf('.');
  const base = lastDot > 0 ? originalName.slice(0, lastDot) : originalName;
  return `${base}.${format}`;
}

/**
 * Format file size in human-readable format
 */
export function formatFileSize(bytes: number): string {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`;
}

/**
 * Determine file category based on MIME type and extension
 */
export function getFileCategory(file: File): FileCategory {
  const mimeType = file.type.toLowerCase();
  const extension = file.name.split('.').pop()?.toLowerCase() || '';

  // Video types
  if (
    mimeType.startsWith('video/') ||
    ['mp4', 'webm', 'ogg', 'mov', 'avi', 'mkv', 'flv', 'wmv', 'm4v', '3gp'].includes(extension)
  ) {
    return 'video';
  }

  // Audio types
  if (
    mimeType.startsWith('audio/') ||
    ['mp3', 'wav', 'ogg', 'flac', 'aac', 'm4a', 'wma', 'opus', 'mid', 'midi'].includes(extension)
  ) {
    return 'audio';
  }

  // Image types
  if (
    mimeType.startsWith('image/') ||
    ['jpg', 'jpeg', 'png', 'gif', 'webp', 'svg', 'bmp', 'tiff', 'ico', 'heic', 'avif'].includes(
      extension
    )
  ) {
    return 'image';
  }

  // Document types
  if (
    mimeType.startsWith('application/') &&
    [
      'pdf',
      'doc',
      'docx',
      'xls',
      'xlsx',
      'ppt',
      'pptx',
      'txt',
      'rtf',
      'odt',
      'ods',
      'odp',
    ].includes(extension)
  ) {
    return 'document';
  }

  // Text-based documents (txt, rtf, etc.) - check extension if no mime type
  if (!mimeType && ['txt', 'rtf'].includes(extension)) {
    return 'document';
  }

  // Archive types
  if (
    ['zip', 'rar', '7z', 'tar', 'gz', 'bz2', 'xz', 'iso'].includes(extension) ||
    mimeType.includes('zip') ||
    mimeType.includes('tar') ||
    mimeType.includes('gzip') ||
    mimeType.includes('rar') ||
    mimeType.includes('7z')
  ) {
    return 'archive';
  }

  // Utility types (code, config, etc.)
  if (
    [
      'json',
      'xml',
      'yaml',
      'yml',
      'csv',
      'tsv',
      'sql',
      'js',
      'ts',
      'jsx',
      'tsx',
      'html',
      'css',
      'scss',
      'md',
    ].includes(extension)
  ) {
    return 'utility';
  }

  return 'unknown';
}

/**
 * Create FileInfo object from File
 */
export function createFileInfo(file: File): FileInfo {
  return {
    file,
    id: generateFileId(),
    name: file.name,
    size: file.size,
    type: file.type || 'application/octet-stream',
    lastModified: file.lastModified,
    category: getFileCategory(file),
  };
}

/**
 * Process multiple files into FileInfo array
 */
export function processFiles(files: FileList | File[]): FileInfo[] {
  const fileArray = Array.from(files);
  return fileArray.map(createFileInfo);
}

/**
 * Validate file against constraints
 */
export interface ValidationResult {
  valid: boolean;
  error?: string;
}

export function validateFile(
  file: File,
  acceptedTypes: string[] = [],
  maxFileSize: number = 100 * 1024 * 1024 // 100MB default
): ValidationResult {
  if (maxFileSize > 0 && file.size > maxFileSize) {
    return {
      valid: false,
      error: `File "${file.name}" exceeds maximum size of ${formatFileSize(maxFileSize)}`,
    };
  }

  if (acceptedTypes.length > 0) {
    const isAccepted = acceptedTypes.some(type => {
      if (type.startsWith('.')) {
        return file.name.toLowerCase().endsWith(type.toLowerCase());
      }
      if (type.endsWith('/*')) {
        return file.type.startsWith(type.slice(0, -1));
      }
      return file.type === type;
    });

    if (!isAccepted) {
      return {
        valid: false,
        error: `File "${file.name}" is not an accepted file type`,
      };
    }
  }

  return { valid: true };
}

/**
 * Filter and validate files
 */
export function filterValidFiles(
  files: File[],
  acceptedTypes: string[] = [],
  maxFileSize: number = 100 * 1024 * 1024,
  maxFiles: number = 50
): { validFiles: FileInfo[]; errors: string[] } {
  const errors: string[] = [];
  const validFiles: FileInfo[] = [];

  const filesToProcess = files.slice(0, maxFiles);

  for (const file of filesToProcess) {
    const validation = validateFile(file, acceptedTypes, maxFileSize);
    if (validation.valid) {
      validFiles.push(createFileInfo(file));
    } else if (validation.error) {
      errors.push(validation.error);
    }
  }

  if (files.length > maxFiles) {
    errors.push(
      `Maximum ${maxFiles} files allowed. ${files.length - maxFiles} files were ignored.`
    );
  }

  return { validFiles, errors };
}

/**
 * Format compatibility matrix
 */
export const FORMAT_COMPATIBILITY_MATRIX: Record<string, Record<string, string[]>> = {
  video: {
    mp4: ['mp4', 'webm', 'mov'],
    webm: ['mp4', 'mov'],
    // Note: mp4→webm and webm→mp4 are the primary cross-format conversions supported
    // by @ffmpeg/core with minimal codec selection (libx264 + libvpx/vorbis)
  },
  audio: {
    mp3: ['mp3', 'wav', 'aac', 'ogg', 'flac'],
    wav: ['wav', 'mp3', 'aac', 'ogg', 'flac'],
    aac: ['aac', 'mp3', 'ogg', 'wav'],
    ogg: ['ogg', 'mp3', 'aac', 'wav'],
    flac: ['flac', 'ogg', 'wav', 'mp3'],
  },
};

/**
 * Get compatible output formats for a category
 */
export function getCompatibleFormats(category: FileCategory): string[] {
  const mapping = FORMAT_COMPATIBILITY_MATRIX[category];
  return mapping ? Object.keys(mapping) : [];
}

/**
 * Get supported source formats for a target format
 */
export function getSupportedSources(category: FileCategory, targetFormat: string): string[] {
  const mapping = FORMAT_COMPATIBILITY_MATRIX[category];
  return mapping ? mapping[targetFormat] || [] : [];
}

/**
 * Validate output file signature (magic bytes / file signature)
 *
 * Checks the first bytes of the blob against known format signatures:
 * - WAV: RIFF header + WAVE tag at offset 0
 * - MP4: ftyp box at offset 4 (first 4 bytes "ftyp")
 * - ZIP: PK signature (0x504B) at offset 0
 * - PNG: 89 50 4E 47 at offset 0
 * - JPEG: FF D8 FF at offset 0
 * - GIF: 47 49 46 at offset 0
 * - OGG: OggS at offset 0
 * - FLAC: fLaC at offset 0
 * - ADTS AAC: 12 bytes starting with 0xFF F1
 *
 * Returns validation result with validity and optional error message.
 */
export async function validateOutputSignature(
  blob: Blob,
  format: string
): Promise<ValidationResult> {
  // Empty blob is always invalid
  if (blob.size === 0) {
    return { valid: false, error: 'Empty output file' };
  }

  // Only validate formats that have known signatures in Phase 1
  const formatLower = format.toLowerCase();

  // Convert blob to Uint8Array for reading magic bytes
  // Blob.arrayBuffer() returns ArrayBuffer; wrap in Uint8Array
  const buffer = await blob.arrayBuffer();
  const u8 = new Uint8Array(buffer);

  // Minimum bytes needed: at least 8 for most checks
  const minBytes = Math.min(16, blob.size);
  const firstBytes = u8.slice(0, minBytes);

  // Helper: check if a byte sequence exists at the start
  const hasSignature = (sig: number[]): boolean => {
    if (sig.length > firstBytes.length) return false;
    return firstBytes.slice(0, sig.length).every((b, i) => b === sig[i]);
  };

  // WAV: RIFF at offset 0, WAVE at offset 8
  if (
    hasSignature([0x52, 0x49, 0x46, 0x46]) &&
    firstBytes.length >= 12 &&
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
  if (hasSignature([0x1a, 0x45, 0xdf, 0xa3])) {
    if (formatLower === 'webm') {
      return { valid: true };
    }
  }

  // MP3: FF FB (MPEG-1 Layer III) or FF F3 or FF F2 at offset 0
  // Handle valid MP3 files with ID3 metadata at the start
  // ID3 headers start with "ID3" (0x49 0x44 0x33) - skip them to find the MPEG audio frame sync word
  if (firstBytes.length >= 2 && firstBytes[0] === 0xff && (firstBytes[1] & 0xe0) === 0xe0) {
    if (formatLower === 'mp3') {
      return { valid: true };
    }
  }
  // Check for MP3 after optional ID3 header (ID3 starts at offset 0 with "ID3")
  if (
    formatLower === 'mp3' &&
    firstBytes.length >= 3 &&
    firstBytes[0] === 0x49 &&
    firstBytes[1] === 0x44 &&
    firstBytes[2] === 0x33
  ) {
    // File has ID3 header; check for MP3 sync word after the ID3 header
    // ID3v2 header is 10 bytes minimum (identifier + version + flags + size), so check offset 10+
    const id3Size =
      ((firstBytes[6] & 0x7f) << 21) |
      ((firstBytes[7] & 0x7f) << 14) |
      ((firstBytes[8] & 0x7f) << 7) |
      (firstBytes[9] & 0x7f);
    const mp3Offset = 10 + id3Size;
    if (
      firstBytes.length >= mp3Offset + 2 &&
      firstBytes[mp3Offset] === 0xff &&
      (firstBytes[mp3Offset + 1] & 0xe0) === 0xe0
    ) {
      return { valid: true };
    }
  }

  // MP4: ftyp box at offset 4 (bytes 4-7 should be "ftyp")
  if (
    firstBytes.length >= 8 &&
    firstBytes[4] === 0x66 &&
    firstBytes[5] === 0x74 &&
    firstBytes[6] === 0x79 &&
    firstBytes[7] === 0x70
  ) {
    if (formatLower === 'mp4' || formatLower === 'mov') {
      return { valid: true };
    }
  }

  // ZIP: PK signature 0x504B at offset 0
  if (hasSignature([0x50, 0x4b])) {
    if (formatLower === 'zip') {
      return { valid: true };
    }
  }

  // PNG: 89 50 4E 47 at offset 0
  if (hasSignature([0x89, 0x50, 0x4e, 0x47])) {
    if (formatLower === 'png') {
      return { valid: true };
    }
  }

  // JPEG: FF D8 FF at offset 0
  if (hasSignature([0xff, 0xd8, 0xff])) {
    if (formatLower === 'jpg' || formatLower === 'jpeg') {
      return { valid: true };
    }
  }

  // GIF: 47 49 46 at offset 0 ("GIF")
  if (hasSignature([0x47, 0x49, 0x46])) {
    if (formatLower === 'gif') {
      return { valid: true };
    }
  }

  // OGG: OggS at offset 0 ("OggS" magic — first 4 bytes)
  // OggS: 0x4F 0x67 0x67 0x53
  if (hasSignature([0x4f, 0x67, 0x67, 0x53])) {
    if (formatLower === 'ogg') {
      return { valid: true };
    }
  }

  // FLAC: fLaC at offset 0 ("fLaC")
  // fLaC: 0x66 0x4C 0x61 0x43
  if (hasSignature([0x66, 0x4c, 0x61, 0x43])) {
    if (formatLower === 'flac') {
      return { valid: true };
    }
  }

  // ADTS AAC: sync word 0xFFF in first 2 bytes
  // ADTS: first 2 bytes have high 12 bits set (0xFFF)
  if (
    firstBytes.length >= 2 &&
    (firstBytes[0] & 0xff) === 0xff &&
    (firstBytes[1] & 0xf0) === 0xf0
  ) {
    if (formatLower === 'aac') {
      return { valid: true };
    }
  }

  // If no specific signature matched but blob has content, it might still be valid
  // However, for strict Phase 1 validation, return invalid if no signature matched
  return {
    valid: false,
    error: `Output file signature does not match expected format "${format}". The converted file may be corrupted.`,
  };
}

/**
 * Category configurations
 */
export const CATEGORIES: CategoryConfig[] = [
  {
    id: 'video',
    label: 'Video',
    description: 'Convert video formats',
    icon: categoryIcons.video,
    extensions: ['mp4', 'webm', 'ogg', 'mov', 'avi', 'mkv', 'flv', 'wmv', 'm4v', '3gp'],
    mimeTypes: ['video/'],
    color: 'primary',
  },
  {
    id: 'audio',
    label: 'Audio',
    description: 'Convert audio formats',
    icon: categoryIcons.audio,
    extensions: ['mp3', 'wav', 'ogg', 'flac', 'aac', 'm4a', 'wma', 'opus', 'mid', 'midi'],
    mimeTypes: ['audio/'],
    color: 'green',
  },
  {
    id: 'image',
    label: 'Images',
    description: 'Convert image formats',
    icon: categoryIcons.image,
    extensions: ['jpg', 'jpeg', 'png', 'gif', 'webp', 'svg', 'bmp', 'tiff', 'ico', 'heic', 'avif'],
    mimeTypes: ['image/'],
    color: 'purple',
  },
  {
    id: 'document',
    label: 'Documents',
    description: 'Convert document formats',
    icon: categoryIcons.document,
    extensions: [
      'pdf',
      'doc',
      'docx',
      'xls',
      'xlsx',
      'ppt',
      'pptx',
      'txt',
      'rtf',
      'odt',
      'ods',
      'odp',
    ],
    mimeTypes: ['application/pdf', 'application/msword', 'application/vnd.openxmlformats'],
    color: 'orange',
  },
  {
    id: 'archive',
    label: 'Archives',
    description: 'Extract and convert archives',
    icon: categoryIcons.archive,
    extensions: ['zip', 'rar', '7z', 'tar', 'gz', 'bz2', 'xz', 'iso'],
    mimeTypes: [
      'application/zip',
      'application/x-rar',
      'application/x-7z-compressed',
      'application/x-tar',
      'application/gzip',
    ],
    color: 'red',
  },
  {
    id: 'utility',
    label: 'Utilities',
    description: 'Code, config & data files',
    icon: categoryIcons.utility,
    extensions: [
      'json',
      'xml',
      'yaml',
      'yml',
      'csv',
      'tsv',
      'sql',
      'js',
      'ts',
      'jsx',
      'tsx',
      'html',
      'css',
      'scss',
      'md',
    ],
    mimeTypes: ['application/json', 'text/csv', 'application/xml', 'text/yaml'],
    color: 'teal',
  },
];

/**
 * Get category config by ID
 */
export function getCategoryConfig(category: FileCategory): CategoryConfig | undefined {
  return CATEGORIES.find(c => c.id === category);
}

/**
 * Count files by category
 */
export function countFilesByCategory(files: FileInfo[]): Record<FileCategory, number> {
  const counts: Record<FileCategory, number> = {
    video: 0,
    audio: 0,
    image: 0,
    document: 0,
    archive: 0,
    utility: 0,
    unknown: 0,
  };

  for (const file of files) {
    counts[file.category]++;
  }

  return counts;
}
