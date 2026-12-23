/**
 * Custom hook for handling file drag and drop
 */

import { useCallback, useRef, useState } from 'react';
import { FileInfo } from '../types';
import { filterValidFiles } from '../utils/fileUtils';

interface UseFileDropOptions {
  acceptedTypes?: string[];
  maxFiles?: number;
  maxFileSize?: number;
  initialFiles?: FileInfo[];
  onFilesChange?: (files: FileInfo[]) => void;
  onErrors?: (errors: string[]) => void;
}

interface UseFileDropReturn {
  isDragActive: boolean;
  files: FileInfo[];
  errors: string[];
  getRootProps: () => React.HTMLAttributes<HTMLDivElement>;
  getInputProps: () => React.InputHTMLAttributes<HTMLInputElement>;
  clearFiles: () => void;
  removeFile: (id: string) => void;
}

export function useFileDrop({
  acceptedTypes = [],
  maxFiles = 50,
  maxFileSize = 100 * 1024 * 1024,
  initialFiles = [],
  onFilesChange,
  onErrors,
}: UseFileDropOptions = {}): UseFileDropReturn {
  const [isDragActive, setIsDragActive] = useState(false);
  const [files, setFiles] = useState<FileInfo[]>(initialFiles);
  const [errors, setErrors] = useState<string[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const clearFiles = useCallback(() => {
    setFiles([]);
    setErrors([]);
    onFilesChange?.([]);
  }, [onFilesChange]);

  const removeFile = useCallback(
    (id: string) => {
      setFiles(prev => {
        const updated = prev.filter(f => f.id !== id);
        onFilesChange?.(updated);
        return updated;
      });
    },
    [onFilesChange]
  );

  const handleFiles = useCallback(
    (newFiles: File[]) => {
      const { validFiles, errors: newErrors } = filterValidFiles(
        newFiles,
        acceptedTypes,
        maxFileSize,
        maxFiles
      );

      setFiles(prev => {
        const combined = [...prev, ...validFiles].slice(0, maxFiles);
        onFilesChange?.(combined);
        return combined;
      });

      if (newErrors.length > 0) {
        setErrors(prev => [...prev, ...newErrors]);
        onErrors?.([...errors, ...newErrors]);
      }
    },
    [acceptedTypes, maxFileSize, maxFiles, onFilesChange, onErrors, errors]
  );

  const getRootProps = useCallback(
    () => ({
      onDragEnter: (e: React.DragEvent) => {
        e.preventDefault();
        e.stopPropagation();
        setIsDragActive(true);
      },
      onDragLeave: (e: React.DragEvent) => {
        e.preventDefault();
        e.stopPropagation();
        setIsDragActive(false);
      },
      onDragOver: (e: React.DragEvent) => {
        e.preventDefault();
        e.stopPropagation();
      },
      onDrop: (e: React.DragEvent) => {
        e.preventDefault();
        e.stopPropagation();
        setIsDragActive(false);

        if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
          handleFiles(Array.from(e.dataTransfer.files));
        }
      },
      onClick: () => fileInputRef.current?.click(),
      className: 'relative',
    }),
    [handleFiles]
  );

  const getInputProps = useCallback(
    () => ({
      ref: fileInputRef,
      type: 'file',
      multiple: true,
      accept: acceptedTypes.join(','),
      onChange: (e: React.ChangeEvent<HTMLInputElement>) => {
        if (e.target.files && e.target.files.length > 0) {
          handleFiles(Array.from(e.target.files));
          // Reset input value to allow selecting same file again
          e.target.value = '';
        }
      },
      style: { display: 'none' },
    }),
    [acceptedTypes, handleFiles]
  );

  return {
    isDragActive,
    files,
    errors,
    getRootProps,
    getInputProps,
    clearFiles,
    removeFile,
  };
}
