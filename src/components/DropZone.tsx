/**
 * DropZone component for drag-and-drop file selection
 */

import { useFileDrop } from '../hooks/useFileDrop';
import { formatFileSize } from '../utils/fileUtils';
import { FileInfo } from '../types';

interface DropZoneProps {
  onFilesSelected: (files: FileInfo[]) => void;
  acceptedTypes?: string[];
  maxFiles?: number;
  maxFileSize?: number;
  initialFiles?: FileInfo[];
  disabled?: boolean;
}

export function DropZone({
  onFilesSelected,
  acceptedTypes = [],
  maxFiles = 50,
  maxFileSize = 100 * 1024 * 1024,
  initialFiles = [],
  disabled = false,
}: DropZoneProps) {
  const { isDragActive, files, errors, getRootProps, getInputProps, clearFiles, removeFile } =
    useFileDrop({
      acceptedTypes,
      maxFiles,
      maxFileSize,
      initialFiles,
      onFilesChange: onFilesSelected,
    });

  const formatAcceptedTypes = (types: string[]): string => {
    return types.map(t => (t.startsWith('.') ? t : t.replace('/*', ''))).join(', ');
  };

  return (
    <div className="w-full">
      <div
        {...getRootProps()}
        className={`
          relative rounded-xl border-2 border-dashed transition-all duration-200
          ${disabled ? 'opacity-50 cursor-not-allowed' : ''}
          ${
            isDragActive
              ? 'border-primary-500 bg-primary-50'
              : 'border-neutral-300 hover:border-primary-400 hover:bg-neutral-50'
          }
        `}
        role="button"
        tabIndex={disabled ? -1 : 0}
        aria-label="Drag and drop files here, or click to browse"
        aria-describedby="dropzone-hint"
      >
        <input {...getInputProps()} disabled={disabled} />
        <div className="flex flex-col items-center justify-center p-8 sm:p-12 text-center">
          <div
            className={`
              mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full
              ${isDragActive ? 'bg-primary-100 text-primary-600' : 'bg-neutral-100 text-neutral-400'}
              transition-colors duration-200
            `}
            aria-hidden="true"
          >
            <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={1.5}
                d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12"
              />
            </svg>
          </div>
          <h3 className="text-lg font-medium text-neutral-900">
            {isDragActive ? 'Drop files here' : 'Drag & drop files here'}
          </h3>
          <p id="dropzone-hint" className="mt-1 text-sm text-neutral-500">
            {files.length > 0
              ? `${files.length} file${files.length !== 1 ? 's' : ''} selected`
              : 'or click to browse'}
          </p>
          {acceptedTypes.length > 0 && (
            <p className="mt-2 text-xs text-neutral-400">
              Accepted: {formatAcceptedTypes(acceptedTypes)}
            </p>
          )}
          <p className="mt-2 text-xs text-neutral-400">
            Max {maxFiles} files, {formatFileSize(maxFileSize)} each
          </p>
        </div>
      </div>

      {errors.length > 0 && (
        <div className="mt-4 rounded-lg bg-red-50 p-4" role="alert">
          <h4 className="text-sm font-medium text-red-800">Some files could not be added:</h4>
          <ul className="mt-2 space-y-1 max-h-40 overflow-y-auto scrollbar-thin">
            {errors.map((error, index) => (
              <li key={index} className="text-sm text-red-700">
                {error}
              </li>
            ))}
          </ul>
        </div>
      )}

      {files.length > 0 && <FileList files={files} onRemove={removeFile} onClear={clearFiles} />}
    </div>
  );
}

interface FileListProps {
  files: FileInfo[];
  onRemove: (id: string) => void;
  onClear: () => void;
}

function FileList({ files, onRemove, onClear }: FileListProps) {
  return (
    <div className="mt-6 rounded-xl border border-neutral-200 bg-white overflow-hidden">
      <div className="flex items-center justify-between border-b border-neutral-200 px-4 py-3">
        <h4 className="text-sm font-medium text-neutral-900">Selected Files ({files.length})</h4>
        <button
          type="button"
          onClick={onClear}
          className="text-sm font-medium text-primary-600 hover:text-primary-700 transition-colors"
        >
          Clear all
        </button>
      </div>
      <div className="max-h-96 overflow-y-auto scrollbar-thin divide-y divide-neutral-100">
        {files.map(file => (
          <div
            key={file.id}
            className="flex items-center gap-4 px-4 py-3 hover:bg-neutral-50 transition-colors"
          >
            <div
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-neutral-100"
              aria-hidden="true"
            >
              {getFileIcon(file.category)}
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium text-neutral-900 truncate" title={file.name}>
                {file.name}
              </p>
              <p className="text-xs text-neutral-500">
                {formatFileSize(file.size)} • {file.category}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onRemove(file.id)}
              className="flex shrink-0 items-center justify-center rounded-lg p-1.5 text-neutral-400 hover:text-red-600 hover:bg-red-50 transition-colors"
              aria-label={`Remove ${file.name}`}
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M6 18L18 6M6 6l12 12"
                />
              </svg>
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}

function getFileIcon(category: FileInfo['category']) {
  const icons: Record<FileInfo['category'], React.ReactNode> = {
    video: (
      <svg
        className="w-5 h-5 text-primary-600"
        fill="none"
        stroke="currentColor"
        viewBox="0 0 24 24"
      >
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={2}
          d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z"
        />
      </svg>
    ),
    audio: (
      <svg className="w-5 h-5 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={2}
          d="M9 19V6l12-3v13M9 19c0 1.805.996 3.392 2.5 4.282M9 19a2 2 0 002 2h10a2 2 0 002-2V6a2 2 0 00-2-2H11a2 2 0 00-2 2v13z"
        />
      </svg>
    ),
    image: (
      <svg
        className="w-5 h-5 text-purple-600"
        fill="none"
        stroke="currentColor"
        viewBox="0 0 24 24"
      >
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={2}
          d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"
        />
      </svg>
    ),
    document: (
      <svg
        className="w-5 h-5 text-orange-600"
        fill="none"
        stroke="currentColor"
        viewBox="0 0 24 24"
      >
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={2}
          d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
        />
      </svg>
    ),
    archive: (
      <svg className="w-5 h-5 text-red-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={2}
          d="M5 8h14M5 8a2 2 0 110-4h14a2 2 0 110 4M5 8v10a2 2 0 002 2h10a2 2 0 002-2V8m-9 4h4"
        />
      </svg>
    ),
    utility: (
      <svg className="w-5 h-5 text-teal-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={2}
          d="M10 20l4-16m4 4l4 4-4 4M6 16l-4-4 4-4"
        />
      </svg>
    ),
    unknown: (
      <svg
        className="w-5 h-5 text-neutral-400"
        fill="none"
        stroke="currentColor"
        viewBox="0 0 24 24"
      >
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={2}
          d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
        />
      </svg>
    ),
  };
  return icons[category] || icons.unknown;
}
