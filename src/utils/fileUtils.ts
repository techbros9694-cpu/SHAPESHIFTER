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
