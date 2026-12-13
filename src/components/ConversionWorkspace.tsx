/**
 * Main Conversion Workspace component
 */

import { useState } from 'react';
import { DropZone } from './DropZone';
import { CategoryGrid, CategoryCard } from './CategoryCard';
import { CATEGORIES } from '../utils/fileUtils';
import { FileInfo, FileCategory } from '../types';

export function ConversionWorkspace() {
  const [files, setFiles] = useState<FileInfo[]>([]);
  const [activeCategory, setActiveCategory] = useState<FileCategory | undefined>(undefined);

  const handleFilesSelected = (newFiles: FileInfo[]) => {
    setFiles(newFiles);
  };

  const handleCategorySelect = (category: FileCategory) => {
    setActiveCategory(activeCategory === category ? undefined : category);
  };

  const getCategoryFiles = (category: FileCategory): FileInfo[] => {
    return files.filter(f => f.category === category);
  };

  return (
    <main className="flex-1" id="convert">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        {/* Hero Section */}
        <section className="mb-12 text-center">
          <h1 className="text-4xl font-bold tracking-tight text-neutral-900 sm:text-5xl">
            Convert Files <span className="text-primary-600">Effortlessly</span>
          </h1>
          <p className="mt-4 text-lg text-neutral-600 max-w-2xl mx-auto">
            Drag and drop your files or browse to select. Choose a category to see available
            conversion options. Professional quality, no upload required.
          </p>
        </section>

        {/* Drop Zone */}
        <section className="mb-12" aria-labelledby="dropzone-heading">
          <h2 id="dropzone-heading" className="sr-only">
            File Selection
          </h2>
          <div className="max-w-3xl mx-auto">
            <DropZone
              onFilesSelected={handleFilesSelected}
              maxFiles={50}
              maxFileSize={500 * 1024 * 1024}
            />
          </div>
        </section>

        {/* Category Grid */}
        {files.length > 0 && (
          <section className="mb-12" aria-labelledby="categories-heading">
            <div className="flex items-center justify-between mb-6">
              <h2 id="categories-heading" className="text-2xl font-bold text-neutral-900">
                Select Conversion Category
              </h2>
              <div className="text-sm text-neutral-500">
                {files.length} file{files.length !== 1 ? 's' : ''} selected
              </div>
            </div>
            <CategoryGrid
              categories={CATEGORIES}
              files={files}
              onCategorySelect={handleCategorySelect}
              activeCategory={activeCategory}
            />
          </section>
        )}

        {/* Active Category Detail */}
        {activeCategory && (
          <section className="mb-12" aria-labelledby="conversion-heading">
            <div className="card overflow-hidden">
              <div className="border-b border-neutral-200 px-6 py-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-4">
                    <CategoryCard
                      category={CATEGORIES.find(c => c.id === activeCategory)!}
                      files={files}
                      onClick={() => {}}
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveCategory(undefined)}
                    className="text-sm font-medium text-primary-600 hover:text-primary-700 transition-colors"
                  >
                    Back to categories
                  </button>
                </div>
              </div>
              <div className="p-6">
                <h3 id="conversion-heading" className="text-lg font-semibold text-neutral-900 mb-4">
                  Files for {CATEGORIES.find(c => c.id === activeCategory)?.label} Conversion
                </h3>
                <div className="space-y-3 max-h-96 overflow-y-auto scrollbar-thin">
                  {getCategoryFiles(activeCategory).map(file => (
                    <div
                      key={file.id}
                      className="flex items-center justify-between p-4 rounded-lg border border-neutral-200 hover:bg-neutral-50 transition-colors"
                    >
                      <div className="flex items-center gap-4">
                        <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-neutral-100">
                          <CategoryCard
                            category={CATEGORIES.find(c => c.id === activeCategory)!}
                            files={[file]}
                            onClick={() => {}}
                          />
                        </div>
                        <div>
                          <p
                            className="font-medium text-neutral-900 truncate max-w-xs"
                            title={file.name}
                          >
                            {file.name}
                          </p>
                          <p className="text-sm text-neutral-500">
                            {file.size === 0 ? '0 B' : `${(file.size / 1024).toFixed(1)} KB`}
                          </p>
                        </div>
                      </div>
                      <button type="button" className="btn-secondary text-sm" disabled>
                        Convert
                      </button>
                    </div>
                  ))}
                </div>
                {getCategoryFiles(activeCategory).length === 0 && (
                  <div className="text-center py-12 text-neutral-500">
                    <p>No files in this category</p>
                    <p className="text-sm mt-1">Add files of this type to enable conversion</p>
                  </div>
                )}
              </div>
            </div>
          </section>
        )}

        {/* Empty State */}
        {files.length === 0 && (
          <section className="text-center py-16" aria-labelledby="empty-state-heading">
            <h2 id="empty-state-heading" className="sr-only">
              No files selected
            </h2>
            <div className="mx-auto max-w-md">
              <svg
                className="mx-auto h-16 w-16 text-neutral-300"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
                aria-hidden="true"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={1}
                  d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12"
                />
              </svg>
              <h3 className="mt-4 text-lg font-medium text-neutral-900">No files selected yet</h3>
              <p className="mt-2 text-neutral-600">
                Drag and drop files above or click to browse. Once you add files, conversion
                categories will appear here.
              </p>
            </div>
          </section>
        )}
      </div>
    </main>
  );
}
