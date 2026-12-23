/**
 * Tests for file utility functions
 */

import { describe, it, expect } from 'vitest';
import {
  formatFileSize,
  getFileCategory,
  createFileInfo,
  processFiles,
  filterValidFiles,
  validateFile,
  countFilesByCategory,
  getOutputFileName,
  CATEGORIES,
  getCategoryConfig,
} from './fileUtils';

describe('fileUtils', () => {
  describe('formatFileSize', () => {
    it('formats 0 bytes correctly', () => {
      expect(formatFileSize(0)).toBe('0 B');
    });

    it('formats bytes correctly', () => {
      expect(formatFileSize(500)).toBe('500 B');
    });

    it('formats kilobytes correctly', () => {
      expect(formatFileSize(1024)).toBe('1 KB');
      expect(formatFileSize(1536)).toBe('1.5 KB');
    });

    it('formats megabytes correctly', () => {
      expect(formatFileSize(1024 * 1024)).toBe('1 MB');
    });

    it('formats gigabytes correctly', () => {
      expect(formatFileSize(1024 * 1024 * 1024)).toBe('1 GB');
    });

    it('formats terabytes correctly', () => {
      expect(formatFileSize(1024 * 1024 * 1024 * 1024)).toBe('1 TB');
    });
  });

  describe('getFileCategory', () => {
    const createMockFile = (name: string, type: string): File => {
      return new File([''], name, { type });
    };

    it('identifies video files', () => {
      expect(getFileCategory(createMockFile('test.mp4', 'video/mp4'))).toBe('video');
      expect(getFileCategory(createMockFile('test.mov', ''))).toBe('video');
    });

    it('identifies audio files', () => {
      expect(getFileCategory(createMockFile('test.mp3', 'audio/mpeg'))).toBe('audio');
      expect(getFileCategory(createMockFile('test.flac', ''))).toBe('audio');
    });

    it('identifies image files', () => {
      expect(getFileCategory(createMockFile('test.jpg', 'image/jpeg'))).toBe('image');
      expect(getFileCategory(createMockFile('test.webp', ''))).toBe('image');
    });

    it('identifies document files', () => {
      expect(getFileCategory(createMockFile('test.pdf', 'application/pdf'))).toBe('document');
      expect(getFileCategory(createMockFile('test.docx', 'application/vnd.openxmlformats'))).toBe(
        'document'
      );
    });

    it('identifies archive files', () => {
      expect(getFileCategory(createMockFile('test.zip', 'application/zip'))).toBe('archive');
      expect(getFileCategory(createMockFile('test.rar', ''))).toBe('archive');
    });

    it('identifies utility files', () => {
      expect(getFileCategory(createMockFile('test.json', 'application/json'))).toBe('utility');
      expect(getFileCategory(createMockFile('test.ts', ''))).toBe('utility');
    });

    it('returns unknown for unrecognized files', () => {
      expect(getFileCategory(createMockFile('test.xyz', ''))).toBe('unknown');
    });
  });

  describe('createFileInfo', () => {
    it('creates FileInfo with correct properties for PDF', () => {
      const file = new File(['pdf content'], 'test.pdf', { type: 'application/pdf' });
      const info = createFileInfo(file);

      expect(info.file).toBe(file);
      expect(info.name).toBe('test.pdf');
      expect(info.type).toBe('application/pdf');
      expect(info.size).toBeGreaterThan(0);
      expect(info.category).toBe('document');
      expect(info.id).toBeDefined();
    });

    it('creates FileInfo for DOCX document', () => {
      const file = new File(['docx content'], 'test.docx', {
        type: 'application/vnd.openxmlformats',
      });
      const info = createFileInfo(file);

      expect(info.name).toBe('test.docx');
      expect(info.type).toBe('application/vnd.openxmlformats');
      expect(info.category).toBe('document');
    });

    it('creates FileInfo for unknown category', () => {
      const file = new File(['text content'], 'test.txt', { type: 'text/plain' });
      const info = createFileInfo(file);

      expect(info.name).toBe('test.txt');
      expect(info.type).toBe('text/plain');
      expect(info.category).toBe('unknown');
    });
  });

  describe('processFiles', () => {
    it('processes File array correctly', () => {
      const files = [new File(['a'], 'a.txt', { type: 'text/plain' })];
      const result = processFiles(files);
      expect(result).toHaveLength(1);
    });
  });

  describe('validateFile', () => {
    it('validates file size', () => {
      const smallFile = new File(['a'], 'small.txt', { type: 'text/plain' });
      // Create a file with mocked size to avoid jsdom limitations
      const largeFile = new File(['test content'], 'large.txt', { type: 'text/plain' });
      Object.defineProperty(largeFile, 'size', { value: 200 * 1024 * 1024, writable: true });

      expect(validateFile(smallFile, [], 100 * 1024 * 1024).valid).toBe(true);
      expect(validateFile(largeFile, [], 100 * 1024 * 1024).valid).toBe(false);
    });

    it('validates accepted types', () => {
      const file = new File(['a'], 'test.mp4', { type: 'video/mp4' });
      expect(validateFile(file, ['.mp4'], 0).valid).toBe(true);
      expect(validateFile(file, ['.jpg'], 0).valid).toBe(false);
    });
  });

  describe('filterValidFiles', () => {
    it('filters valid files and collects errors', () => {
      const files = [
        new File(['a'], 'valid.txt', { type: 'text/plain' }),
        new File(['test content'], 'large.txt', { type: 'text/plain' }),
      ];
      // Mock large file size
      Object.defineProperty(files[1], 'size', { value: 200 * 1024 * 1024, writable: true });

      const { validFiles, errors } = filterValidFiles(files, ['.txt'], 100 * 1024 * 1024);

      expect(validFiles).toHaveLength(1);
      expect(errors).toHaveLength(1);
    });
  });

  describe('countFilesByCategory', () => {
    it('counts files by category correctly', () => {
      const files = [
        {
          id: '1',
          name: 'a.mp4',
          size: 100,
          type: 'video/mp4',
          lastModified: 0,
          category: 'video' as const,
          file: new File([''], 'a.mp4'),
        },
        {
          id: '2',
          name: 'c.jpg',
          size: 300,
          type: 'image/jpeg',
          lastModified: 0,
          category: 'image' as const,
          file: new File([''], 'c.jpg'),
        },
      ];

      const counts = countFilesByCategory(files);

      expect(counts.video).toBe(1);
      expect(counts.image).toBe(1);
      expect(counts.audio).toBe(0);
    });
  });

  describe('getOutputFileName', () => {
    it('replaces only the file extension', () => {
      expect(getOutputFileName('clip.final.mp4', 'webm')).toBe('clip.final.webm');
    });

    it('handles names without an extension and formats with a leading dot', () => {
      expect(getOutputFileName('recording', '.MP3')).toBe('recording.mp3');
    });
  });

  describe('CATEGORIES', () => {
    it('has all six required categories', () => {
      const ids = CATEGORIES.map(c => c.id);
      expect(ids).toContain('video');
      expect(ids).toContain('audio');
      expect(ids).toContain('image');
      expect(ids).toContain('document');
      expect(ids).toContain('archive');
      expect(ids).toContain('utility');
      expect(CATEGORIES).toHaveLength(6);
    });
  });

  describe('getCategoryConfig', () => {
    it('returns config for valid category', () => {
      const config = getCategoryConfig('video');
      expect(config).toBeDefined();
      expect(config?.id).toBe('video');
    });
  });
});
