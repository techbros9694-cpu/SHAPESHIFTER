/**
 * Tests for useFileDrop hook
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useFileDrop } from './useFileDrop';
import React from 'react';

describe('useFileDrop', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('initializes with empty state', () => {
    const { result } = renderHook(() => useFileDrop());

    expect(result.current.isDragActive).toBe(false);
    expect(result.current.files).toEqual([]);
    expect(result.current.errors).toEqual([]);
  });

  it('initializes with provided files', () => {
    const initialFiles = [
      {
        id: 'existing-1',
        name: 'existing.mp4',
        size: 4,
        type: 'video/mp4',
        lastModified: 0,
        category: 'video' as const,
        file: new File(['test'], 'existing.mp4', { type: 'video/mp4' }),
      },
    ];
    const { result } = renderHook(() => useFileDrop({ initialFiles }));

    expect(result.current.files).toHaveLength(1);
    expect(result.current.files[0].name).toBe('existing.mp4');
  });

  it('handles file selection via input', () => {
    const { result } = renderHook(() => useFileDrop());

    const file = new File(['test'], 'test.txt', { type: 'text/plain' });
    const input = document.createElement('input');
    input.type = 'file';
    input.multiple = true;

    // Simulate file selection
    act(() => {
      const event = {
        target: { files: [file], value: '' },
      } as unknown as React.ChangeEvent<HTMLInputElement>;
      result.current.getInputProps().onChange?.(event);
    });

    expect(result.current.files).toHaveLength(1);
    expect(result.current.files[0].name).toBe('test.txt');
  });

  it('handles drag and drop', () => {
    const { result } = renderHook(() => useFileDrop());

    const file = new File(['test'], 'test.txt', { type: 'text/plain' });
    const dataTransfer = {
      files: [file],
    };

    act(() => {
      const dragEnterEvent = {
        preventDefault: vi.fn(),
        stopPropagation: vi.fn(),
        dataTransfer: { files: [] },
      } as unknown as React.DragEvent<HTMLDivElement>;
      result.current.getRootProps().onDragEnter?.(dragEnterEvent);
    });

    expect(result.current.isDragActive).toBe(true);

    act(() => {
      const dropEvent = {
        preventDefault: vi.fn(),
        stopPropagation: vi.fn(),
        dataTransfer,
      } as unknown as React.DragEvent<HTMLDivElement>;
      result.current.getRootProps().onDrop?.(dropEvent);
    });

    expect(result.current.isDragActive).toBe(false);
    expect(result.current.files).toHaveLength(1);
  });

  it('removes files correctly', () => {
    const { result } = renderHook(() => useFileDrop());

    const file1 = new File(['test1'], 'test1.txt', { type: 'text/plain' });
    const file2 = new File(['test2'], 'test2.txt', { type: 'text/plain' });

    act(() => {
      const event = {
        target: { files: [file1, file2], value: '' },
      } as unknown as React.ChangeEvent<HTMLInputElement>;
      result.current.getInputProps().onChange?.(event);
    });

    expect(result.current.files).toHaveLength(2);

    const firstFileId = result.current.files[0].id;

    act(() => {
      result.current.removeFile(firstFileId);
    });

    expect(result.current.files).toHaveLength(1);
    expect(result.current.files[0].name).toBe('test2.txt');
  });

  it('clears all files', () => {
    const { result } = renderHook(() => useFileDrop());

    const file = new File(['test'], 'test.txt', { type: 'text/plain' });

    act(() => {
      const event = {
        target: { files: [file], value: '' },
      } as unknown as React.ChangeEvent<HTMLInputElement>;
      result.current.getInputProps().onChange?.(event);
    });

    expect(result.current.files).toHaveLength(1);

    act(() => {
      result.current.clearFiles();
    });

    expect(result.current.files).toEqual([]);
    expect(result.current.errors).toEqual([]);
  });

  it('validates file size', () => {
    const { result } = renderHook(() => useFileDrop({ maxFileSize: 100 }));

    const largeFile = new File(['x'.repeat(200)], 'large.txt', { type: 'text/plain' });

    act(() => {
      const event = {
        target: { files: [largeFile], value: '' },
      } as unknown as React.ChangeEvent<HTMLInputElement>;
      result.current.getInputProps().onChange?.(event);
    });

    expect(result.current.files).toHaveLength(0);
    expect(result.current.errors).toHaveLength(1);
    expect(result.current.errors[0]).toContain('exceeds maximum size');
  });

  it('validates accepted types', () => {
    const { result } = renderHook(() => useFileDrop({ acceptedTypes: ['.txt', '.md'] }));

    const invalidFile = new File(['test'], 'test.jpg', { type: 'image/jpeg' });

    act(() => {
      const event = {
        target: { files: [invalidFile], value: '' },
      } as unknown as React.ChangeEvent<HTMLInputElement>;
      result.current.getInputProps().onChange?.(event);
    });

    expect(result.current.files).toHaveLength(0);
    expect(result.current.errors).toHaveLength(1);
    expect(result.current.errors[0]).toContain('not an accepted file type');
  });

  it('respects maxFiles limit', () => {
    const { result } = renderHook(() => useFileDrop({ maxFiles: 2 }));

    const files = [
      new File(['a'], 'a.txt', { type: 'text/plain' }),
      new File(['b'], 'b.txt', { type: 'text/plain' }),
      new File(['c'], 'c.txt', { type: 'text/plain' }),
    ];

    act(() => {
      const event = {
        target: { files, value: '' },
      } as unknown as React.ChangeEvent<HTMLInputElement>;
      result.current.getInputProps().onChange?.(event);
    });

    expect(result.current.files).toHaveLength(2);
    expect(result.current.errors.some(e => e.includes('Maximum 2 files allowed'))).toBe(true);
  });

  it('calls onFilesChange callback', () => {
    const onFilesChange = vi.fn();
    const { result } = renderHook(() => useFileDrop({ onFilesChange }));

    const file = new File(['test'], 'test.txt', { type: 'text/plain' });

    act(() => {
      const event = {
        target: { files: [file], value: '' },
      } as unknown as React.ChangeEvent<HTMLInputElement>;
      result.current.getInputProps().onChange?.(event);
    });

    expect(onFilesChange).toHaveBeenCalledWith(
      expect.arrayContaining([expect.objectContaining({ name: 'test.txt' })])
    );
  });

  it('calls onErrors callback', () => {
    const onErrors = vi.fn();
    const { result } = renderHook(() => useFileDrop({ maxFileSize: 100, onErrors }));

    const largeFile = new File(['x'.repeat(200)], 'large.txt', { type: 'text/plain' });

    act(() => {
      const event = {
        target: { files: [largeFile], value: '' },
      } as unknown as React.ChangeEvent<HTMLInputElement>;
      result.current.getInputProps().onChange?.(event);
    });

    expect(onErrors).toHaveBeenCalledWith(
      expect.arrayContaining([expect.stringContaining('exceeds maximum size')])
    );
  });
});
