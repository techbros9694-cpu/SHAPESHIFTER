/**
 * Type definitions for SHAPESHIFTER application
 */

export interface FileInfo {
  file: File;
  id: string;
  name: string;
  size: number;
  type: string;
  lastModified: number;
  category: FileCategory;
}

export type FileCategory =
  'video' | 'audio' | 'image' | 'document' | 'archive' | 'utility' | 'unknown';

export interface CategoryConfig {
  id: FileCategory;
  label: string;
  description: string;
  icon: React.ReactNode;
  extensions: string[];
  mimeTypes: string[];
  color: string;
}

export interface DropZoneProps {
  onFilesSelected: (files: FileInfo[]) => void;
  acceptedTypes?: string[];
  maxFiles?: number;
  maxFileSize?: number; // in bytes
  disabled?: boolean;
}

export interface FileListProps {
  files: FileInfo[];
  onRemove: (id: string) => void;
  onClear: () => void;
}

export interface CategoryCardProps {
  category: CategoryConfig;
  fileCount: number;
  onClick: (category: FileCategory) => void;
  isActive?: boolean;
}
