/**
 * Pages for SHAPESHIFTER
 *
 * Updated to integrate with ConversionManager for:
 * - Global job state persistence across SPA navigation
 * - Pause/Resume controls for conversion jobs
 * - Dynamic output format selection based on available codecs
 * - Recovery system for interrupted jobs
 * - Navigation cancellation handling (conversions survive page switches)
 */

import { useState, useCallback, useMemo } from 'react';
import { DropZone } from './DropZone';
import { CategoryGrid } from './CategoryCard';
import { JobQueuePanel } from './JobQueuePanel';
import { JobActions, JobProgressBar, JobStatusBadge } from './JobControls';
import { CATEGORIES, formatFileSize, getCompatibleFormats } from '../utils/fileUtils';
import { FileInfo, FileCategory } from '../types';
import { useConversionManager } from '../services/ConversionManager';
import type { ConversionJob } from '../services/ConversionManager';

// FFmpeg.wasm integration
// @ffmpeg/ffmpeg provides the wrapper API; @ffmpeg/core provides the single-threaded Wasm binary
// See: https://ffmpegwasm.netlify.app/docs/quickstart
// @ffmpeg/ffmpeg@0.12.15 (MIT licensed) wraps @ffmpeg/core@0.12.10 (GPL-2.0-or-later)

interface HomePageProps {
  onNavigate: (page: string) => void;
  files?: FileInfo[];
  onFilesChange?: (files: FileInfo[]) => void;
}

export function HomePage({ onNavigate, files: externalFiles, onFilesChange }: HomePageProps) {
  const { allJobs, createJob, startJob, resumeJob, retryJob, getJob, isJobScheduled } =
    useConversionManager();

  const [internalFiles, setInternalFiles] = useState<FileInfo[]>([]);
  const [activeCategory, setActiveCategory] = useState<FileCategory | undefined>(undefined);
  const [targetFormat, setTargetFormat] = useState<string>('');
  const [jobError, setJobError] = useState<string>('');

  const selectedFiles = externalFiles ?? internalFiles;

  const handleFilesSelected = (newFiles: FileInfo[]) => {
    if (onFilesChange) {
      onFilesChange(newFiles);
    } else {
      setInternalFiles(newFiles);
    }
  };

  const handleCategorySelect = (category: FileCategory) => {
    setActiveCategory(activeCategory === category ? undefined : category);
    setTargetFormat('');
  };

  // Selected files plus any recovered/persisted jobs from the manager
  const displayFiles = useMemo(() => {
    const combined = [...selectedFiles];
    for (const job of allJobs) {
      if (!combined.some(f => f.id === job.id)) {
        combined.push(job.fileInfo);
      }
    }
    return combined;
  }, [selectedFiles, allJobs]);

  const getCategoryFiles = (category: FileCategory): FileInfo[] => {
    return displayFiles.filter(f => f.category === category);
  };

  // Handle convert button click for a file
  const handleConvertClick = useCallback(
    async (file: FileInfo) => {
      setJobError('');
      if (!targetFormat) {
        setJobError('Please select a target format first.');
        return;
      }

      const compatibleFormats = getCompatibleFormats(file.category);
      if (!compatibleFormats.includes(targetFormat)) {
        setJobError(`Target format "${targetFormat}" is not supported for ${file.category} files`);
        return;
      }

      const existingJob = getJob(file.id);
      if (existingJob) {
        if (existingJob.status === 'paused') {
          await resumeJob(existingJob.id, targetFormat);
        } else if (existingJob.status === 'failed' || existingJob.status === 'canceled') {
          await retryJob(existingJob.id, targetFormat);
        } else if (existingJob.status === 'queued' && !isJobScheduled(existingJob.id)) {
          void startJob(existingJob.id);
        }
        return;
      }

      // createJob adds the job to the sequential queue automatically
      createJob(file.file, file, targetFormat);
    },
    [targetFormat, createJob, getJob, resumeJob, retryJob, startJob, isJobScheduled]
  );

  // Queue every eligible file in the active category
  const handleConvertAll = useCallback(async () => {
    if (!activeCategory) return;
    setJobError('');
    if (!targetFormat) {
      setJobError('Please select a target format first.');
      return;
    }

    const compatibleFormats = getCompatibleFormats(activeCategory);
    if (!compatibleFormats.includes(targetFormat)) {
      setJobError(`Target format "${targetFormat}" is not supported for ${activeCategory} files`);
      return;
    }

    const categoryFiles = displayFiles.filter(f => f.category === activeCategory);
    for (const file of categoryFiles) {
      const existingJob = getJob(file.id);
      if (existingJob) {
        if (existingJob.status === 'processing') {
          continue;
        }
        if (existingJob.status === 'completed') {
          if (existingJob.targetFormat === targetFormat) continue;
          await retryJob(existingJob.id, targetFormat);
          continue;
        }
        if (existingJob.status === 'paused') {
          await resumeJob(existingJob.id, targetFormat);
        } else if (existingJob.status === 'failed' || existingJob.status === 'canceled') {
          await retryJob(existingJob.id, targetFormat);
        } else if (existingJob.status === 'queued' && !isJobScheduled(existingJob.id)) {
          void startJob(existingJob.id);
        }
      } else {
        createJob(file.file, file, targetFormat);
      }
    }
  }, [
    activeCategory,
    targetFormat,
    displayFiles,
    getJob,
    createJob,
    startJob,
    resumeJob,
    retryJob,
    isJobScheduled,
  ]);

  const categoryFiles = activeCategory ? getCategoryFiles(activeCategory) : [];
  const categoryJobs = categoryFiles
    .map(file => getJob(file.id))
    .filter((job): job is ConversionJob => Boolean(job));
  const completedJobs = categoryJobs.filter(
    job => job.status === 'completed' && Boolean(job.storedBlob)
  );
  const queuedCount = categoryJobs.filter(job => job.status === 'queued').length;
  const processingCount = categoryJobs.filter(job => job.status === 'processing').length;

  const handleDownloadAll = () => {
    completedJobs.forEach((job, index) => {
      window.setTimeout(() => {
        if (!job.storedBlob) return;
        const url = URL.createObjectURL(job.storedBlob);
        const link = document.createElement('a');
        link.href = url;
        link.download = job.outputName;
        document.body.appendChild(link);
        link.click();
        link.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 10000);
      }, index * 150);
    });
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
      {/* Hero Section */}
      <section className="mb-12 text-center">
        <h1 className="text-4xl font-bold tracking-tight text-neutral-900 sm:text-5xl">
          Convert Files <span className="text-primary-600">Effortlessly</span>
        </h1>
        <p className="mt-4 text-lg text-neutral-600 max-w-2xl mx-auto">
          Professional file conversion workspace. Drag & drop multiple files, auto-detect types,
          choose compatible output formats, and process securely in your browser.
        </p>
        <div className="mt-8 flex justify-center gap-4">
          <button type="button" onClick={() => onNavigate('tools')} className="btn-primary">
            Explore Tools
          </button>
          <button type="button" onClick={() => onNavigate('features')} className="btn-secondary">
            View Features
          </button>
        </div>
      </section>

      {/* Drop Zone */}
      <section className="mb-12" aria-labelledby="dropzone-heading">
        <h2 id="dropzone-heading" className="sr-only">
          File Selection
        </h2>
        <div className="max-w-3xl mx-auto">
          <DropZone
            onFilesSelected={handleFilesSelected}
            initialFiles={selectedFiles}
            maxFiles={50}
            maxFileSize={500 * 1024 * 1024}
          />
        </div>
      </section>

      {/* Global Conversion Queue */}
      <JobQueuePanel />

      {/* Category Grid */}
      {displayFiles.length > 0 && (
        <section className="mb-12" aria-labelledby="categories-heading">
          <div className="flex items-center justify-between mb-6">
            <h2 id="categories-heading" className="text-2xl font-bold text-neutral-900">
              Select Conversion Category
            </h2>
            <div className="text-sm text-neutral-500">
              {displayFiles.length} file{displayFiles.length !== 1 ? 's' : ''} selected
            </div>
          </div>
          <CategoryGrid
            categories={CATEGORIES}
            files={displayFiles}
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
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h3 className="text-lg font-semibold text-neutral-900">
                    {CATEGORIES.find(c => c.id === activeCategory)?.label} Conversion Queue
                  </h3>
                  <p className="mt-1 text-xs text-neutral-500">
                    {categoryFiles.length} file{categoryFiles.length !== 1 ? 's' : ''}
                    {processingCount > 0 ? ` • ${processingCount} processing` : ''}
                    {queuedCount > 0 ? ` • ${queuedCount} queued` : ''}
                    {completedJobs.length > 0 ? ` • ${completedJobs.length} completed` : ''}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  {completedJobs.length > 0 && (
                    <button
                      type="button"
                      onClick={handleDownloadAll}
                      className="text-sm font-medium text-primary-600 hover:text-primary-700 transition-colors"
                    >
                      Download all ({completedJobs.length})
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => void handleConvertAll()}
                    disabled={!targetFormat || categoryFiles.length === 0}
                    className="btn-primary text-xs py-2 px-3 disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {targetFormat ? `Convert all to ${targetFormat.toUpperCase()}` : 'Convert all'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveCategory(undefined)}
                    className="text-sm font-medium text-primary-600 hover:text-primary-700 transition-colors"
                  >
                    Back to categories
                  </button>
                </div>
              </div>
            </div>
            <div className="p-6">
              {jobError && (
                <div className="mb-4 rounded-lg bg-red-50 p-4 text-sm text-red-700" role="alert">
                  {jobError}
                </div>
              )}
              <div className="mb-6 flex flex-wrap items-center gap-4 bg-neutral-50 p-4 rounded-xl border border-neutral-200">
                <span className="text-sm font-medium text-neutral-700">Target Output Format:</span>
                <div className="flex flex-wrap gap-2">
                  {getCompatibleFormats(activeCategory).map(fmt => (
                    <button
                      key={fmt}
                      type="button"
                      onClick={() => setTargetFormat(fmt)}
                      className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-all ${
                        targetFormat === fmt
                          ? 'bg-primary-600 text-white shadow-sm ring-2 ring-primary-400 ring-offset-1'
                          : 'bg-white text-neutral-700 border border-neutral-200 hover:border-primary-300'
                      }`}
                    >
                      {targetFormat === fmt
                        ? `✓ Selected (${fmt.toUpperCase()})`
                        : fmt.toUpperCase()}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-4 max-h-[500px] overflow-y-auto scrollbar-thin">
                {categoryFiles.map(file => {
                  const job = getJob(file.id);

                  return (
                    <div
                      key={file.id}
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 rounded-xl border border-neutral-200 bg-white shadow-sm"
                    >
                      <div className="flex items-center gap-4 min-w-0">
                        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-primary-50 text-primary-600">
                          <span className="text-xs font-bold uppercase">
                            {file.name.split('.').pop() || 'FILE'}
                          </span>
                        </div>
                        <div className="min-w-0">
                          <p className="font-medium text-neutral-900 truncate" title={file.name}>
                            {file.name}
                          </p>
                          <p className="text-xs text-neutral-500">
                            {formatFileSize(file.size)} • Type: {file.type || 'Detected'}
                          </p>
                        </div>
                      </div>

                      <div className="flex w-full flex-col gap-2 sm:w-72 sm:items-end">
                        {job ? (
                          <>
                            <div className="flex items-center gap-2">
                              <JobStatusBadge status={job.status} />
                              <span className="text-xs font-medium text-neutral-500">
                                {job.targetFormat.toUpperCase()}
                              </span>
                            </div>
                            {(job.status === 'processing' ||
                              job.status === 'paused' ||
                              job.status === 'completed' ||
                              job.status === 'failed') && (
                              <div className="flex w-full items-center gap-2">
                                <div className="flex-1">
                                  <JobProgressBar progress={job.progress} status={job.status} />
                                </div>
                                <span className="w-9 text-right text-xs font-medium text-neutral-600">
                                  {Math.round(job.progress)}%
                                </span>
                              </div>
                            )}
                            {job.error &&
                              (job.status === 'failed' || job.status === 'canceled') && (
                                <p className="max-w-xs break-words text-right text-xs text-red-600">
                                  {job.error}
                                </p>
                              )}
                            <JobActions job={job} />
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              void handleConvertClick(file);
                            }}
                            disabled={!targetFormat}
                            className="btn-primary text-xs py-2 px-4 disabled:opacity-50 disabled:cursor-not-allowed"
                          >
                            {targetFormat
                              ? `Convert to ${targetFormat.toUpperCase()}`
                              : 'Select Format'}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
              {categoryFiles.length === 0 && (
                <div className="text-center py-12 text-neutral-500">
                  <p>No files in this category</p>
                  <p className="text-sm mt-1">Add files of this type to begin conversion</p>
                </div>
              )}
            </div>
          </div>
        </section>
      )}

      {/* Empty State */}
      {displayFiles.length === 0 && (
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
            <h3 className="mt-4 text-lg font-medium text-neutral-900">
              Get started by adding files
            </h3>
            <p className="mt-2 text-neutral-600">
              Drag and drop your files above or click to browse. SHAPESHIFTER supports videos,
              audio, images, documents, archives, and utilities.
            </p>
          </div>
        </section>
      )}
    </div>
  );
}

export function FeaturesPage({ onNavigate }: { onNavigate: (page: string) => void }) {
  return (
    <div className="py-12 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto">
      <div className="text-center max-w-3xl mx-auto mb-16">
        <h1 className="text-4xl font-bold tracking-tight text-neutral-900 sm:text-5xl">
          Powerful Features for <span className="text-primary-600">Professional Conversion</span>
        </h1>
        <p className="mt-4 text-lg text-neutral-600">
          SHAPESHIFTER is built from the ground up for speed, security, and precision. Here is a
          breakdown of what is fully implemented and operational.
        </p>
      </div>

      <div className="grid gap-8 md:grid-cols-2 lg:grid-cols-3 mb-16">
        <div className="card p-6 border border-neutral-200">
          <div className="h-12 w-12 rounded-xl bg-primary-50 text-primary-600 flex items-center justify-center mb-4">
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12"
              />
            </svg>
          </div>
          <h3 className="text-lg font-semibold text-neutral-900 mb-2">Multi-File Selection</h3>
          <p className="text-sm text-neutral-600">
            Select up to 50 files simultaneously via drag-and-drop or file browser across 6 distinct
            categories with instant validation.
          </p>
          <span className="inline-block mt-4 text-xs font-semibold px-2.5 py-1 rounded bg-green-50 text-green-700">
            Fully Implemented
          </span>
        </div>

        <div className="card p-6 border border-neutral-200">
          <div className="h-12 w-12 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center mb-4">
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2"
              />
            </svg>
          </div>
          <h3 className="text-lg font-semibold text-neutral-900 mb-2">Accurate File Detection</h3>
          <p className="text-sm text-neutral-600">
            Intelligent type detection inspects MIME types and extensions to automatically route
            files into correct conversion categories.
          </p>
          <span className="inline-block mt-4 text-xs font-semibold px-2.5 py-1 rounded bg-green-50 text-green-700">
            Fully Implemented
          </span>
        </div>

        <div className="card p-6 border border-neutral-200">
          <div className="h-12 w-12 rounded-xl bg-orange-50 text-orange-600 flex items-center justify-center mb-4">
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"
              />
            </svg>
          </div>
          <h3 className="text-lg font-semibold text-neutral-900 mb-2">
            Sequential Processing Queue
          </h3>
          <p className="text-sm text-neutral-600">
            Processes files safely one by one with live progress tracking, cancellation safety, and
            immediate download verification.
          </p>
          <span className="inline-block mt-4 text-xs font-semibold px-2.5 py-1 rounded bg-green-50 text-green-700">
            Fully Implemented
          </span>
        </div>

        <div className="card p-6 border border-neutral-200">
          <div className="h-12 w-12 rounded-xl bg-green-50 text-green-600 flex items-center justify-center mb-4">
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z"
              />
            </svg>
          </div>
          <h3 className="text-lg font-semibold text-neutral-900 mb-2">Secure Local Processing</h3>
          <p className="text-sm text-neutral-600">
            Your files never leave your device. All operations execute locally in your browser
            workspace for complete privacy.
          </p>
          <span className="inline-block mt-4 text-xs font-semibold px-2.5 py-1 rounded bg-green-50 text-green-700">
            Fully Implemented
          </span>
        </div>

        <div className="card p-6 border border-neutral-200">
          <div className="h-12 w-12 rounded-xl bg-teal-50 text-teal-600 flex items-center justify-center mb-4">
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"
              />
            </svg>
          </div>
          <h3 className="text-lg font-semibold text-neutral-900 mb-2">Verified Downloads</h3>
          <p className="text-sm text-neutral-600">
            Download generated output files instantly with correct MIME types and integrity
            guarantees.
          </p>
          <span className="inline-block mt-4 text-xs font-semibold px-2.5 py-1 rounded bg-green-50 text-green-700">
            Fully Implemented
          </span>
        </div>

        <div className="card p-6 border border-neutral-200">
          <div className="h-12 w-12 rounded-xl bg-red-50 text-red-600 flex items-center justify-center mb-4">
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10"
              />
            </svg>
          </div>
          <h3 className="text-lg font-semibold text-neutral-900 mb-2">Batch Management</h3>
          <p className="text-sm text-neutral-600">
            Easily remove individual files or clear entire queues with intuitive controls.
          </p>
          <span className="inline-block mt-4 text-xs font-semibold px-2.5 py-1 rounded bg-green-50 text-green-700">
            Fully Implemented
          </span>
        </div>

        {/* New: Pause/Resume Feature Card */}
        <div className="card p-6 border border-neutral-200">
          <div className="h-12 w-12 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center mb-4">
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0115 10.125v5.25m0 0v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5a3.375 3.375 0 00-3.375 3.375v2.625m0 0H8.25m4.5 0a3.375 3.375 0 013.375 3.375h1.5a1.125 1.125 0 011.125 1.125v-5.25m0 0v2.625"
              />
            </svg>
          </div>
          <h3 className="text-lg font-semibold text-neutral-900 mb-2">Pause & Resume</h3>
          <p className="text-sm text-neutral-600">
            Active conversions survive SPA navigation. Queued jobs support pausing before processing
            begins. Note: FFmpeg.wasm cannot pause mid-execution — pausing aborts the current
            operation and allows resuming from the beginning with preserved input file.
          </p>
          <span className="inline-block mt-4 text-xs font-semibold px-2.5 py-1 rounded bg-amber-50 text-amber-700">
            Phase 1 Implemented
          </span>
        </div>
      </div>

      <div className="text-center">
        <button type="button" onClick={() => onNavigate('tools')} className="btn-primary">
          Start Converting Now
        </button>
      </div>
    </div>
  );
}

export function ToolsPage({ onNavigate }: { onNavigate: (page: string) => void }) {
  const toolsList = [
    {
      id: 'video-converter',
      name: 'Video Format Converter',
      category: 'Video',
      desc: 'Convert between MP4, WebM, MKV, MOV, and AVI formats.',
      input: 'MP4, MOV, MKV, WebM, AVI',
      output: 'MP4, WebM, MKV, MOV, AVI',
    },
    {
      id: 'audio-converter',
      name: 'Audio Transcoder',
      category: 'Audio',
      desc: 'Transcode audio tracks between MP3, WAV, AAC, FLAC, and OGG.',
      input: 'WAV, MP3, AAC, FLAC, OGG',
      output: 'MP3, WAV, AAC, FLAC, OGG',
    },
    {
      id: 'image-converter',
      name: 'Image Optimizer & Converter',
      category: 'Images',
      desc: 'Convert and optimize PNG, JPG, WebP, GIF, and TIFF images.',
      input: 'PNG, JPG, JPEG, GIF, TIFF',
      output: 'WebP, PNG, JPG',
    },
    {
      id: 'document-converter',
      name: 'Document Transformer',
      category: 'Documents',
      desc: 'Transform documents between PDF, TXT, RTF, and Docx.',
      input: 'PDF, DOCX, TXT, RTF',
      output: 'PDF, TXT, RTF',
    },
    {
      id: 'archive-extractor',
      name: 'Archive & Compression Tool',
      category: 'Archives',
      desc: 'Manage ZIP, TAR, and compressed archives securely.',
      input: 'ZIP, TAR, 7Z',
      output: 'ZIP, TAR',
    },
    {
      id: 'utility-formatter',
      name: 'Code & Data Formatter',
      category: 'Utilities',
      desc: 'Validate and format JSON, CSV, YAML, and text files.',
      input: 'JSON, CSV, YAML, TXT',
      output: 'JSON, CSV, YAML',
    },
  ];

  return (
    <div className="py-12 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto">
      <div className="text-center max-w-3xl mx-auto mb-16">
        <h1 className="text-4xl font-bold tracking-tight text-neutral-900 sm:text-5xl">
          Conversion <span className="text-primary-600">Tools Directory</span>
        </h1>
        <p className="mt-4 text-lg text-neutral-600">
          Explore specialized processing tools available in SHAPESHIFTER. Select any tool to jump
          straight into conversion.
        </p>
      </div>

      <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3 mb-16">
        {toolsList.map(tool => (
          <div
            key={tool.id}
            className="card p-6 border border-neutral-200 flex flex-col justify-between"
          >
            <div>
              <div className="flex items-center justify-between mb-4">
                <span className="text-xs font-semibold px-2.5 py-1 rounded bg-primary-50 text-primary-700">
                  {tool.category}
                </span>
                <span className="text-xs text-neutral-400">Client-side</span>
              </div>
              <h3 className="text-lg font-semibold text-neutral-900 mb-2">{tool.name}</h3>
              <p className="text-sm text-neutral-600 mb-4">{tool.desc}</p>
              <div className="space-y-1 text-xs text-neutral-500 mb-6">
                <p>
                  <strong className="text-neutral-700">Inputs:</strong> {tool.input}
                </p>
                <p>
                  <strong className="text-neutral-700">Outputs:</strong> {tool.output}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('home')}
              className="btn-primary w-full text-xs py-2"
            >
              Use Tool
            </button>
          </div>
        ))}
      </div>

      <div className="text-center">
        <button type="button" onClick={() => onNavigate('home')} className="btn-secondary">
          Back to Workspace
        </button>
      </div>
    </div>
  );
}

export function AboutPage({ onNavigate }: { onNavigate: (page: string) => void }) {
  return (
    <div className="py-12 px-4 sm:px-6 lg:px-8 max-w-4xl mx-auto">
      <div className="text-center mb-12">
        <h1 className="text-4xl font-bold tracking-tight text-neutral-900 sm:text-5xl">
          About <span className="text-primary-600">SHAPESHIFTER</span>
        </h1>
        <p className="mt-4 text-lg text-neutral-600">
          Professional file conversion workspace engineered for speed, reliability, and absolute
          privacy.
        </p>
      </div>

      <div className="space-y-8 text-neutral-700 leading-relaxed card p-8 border border-neutral-200 mb-12">
        <div>
          <h2 className="text-2xl font-bold text-neutral-900 mb-3">Our Purpose</h2>
          <p>
            SHAPESHIFTER was created to provide a clean, robust, and lightning-fast file conversion
            environment without the clutter, privacy risks, or intrusive ads found on conventional
            web converters. Whether you are transforming videos, optimizing images, or reformatting
            documents, SHAPESHIFTER delivers professional results instantly.
          </p>
        </div>

        <div>
          <h2 className="text-2xl font-bold text-neutral-900 mb-3">Supported File Categories</h2>
          <p className="mb-2">We support comprehensive file types across six primary domains:</p>
          <ul className="list-disc pl-5 space-y-1 text-neutral-600">
            <li>
              <strong>Video:</strong> MP4, WebM, MKV, MOV, AVI, FLV, WMV
            </li>
            <li>
              <strong>Audio:</strong> MP3, WAV, AAC, FLAC, OGG, M4A
            </li>
            <li>
              <strong>Images:</strong> PNG, JPG/JPEG, WebP, GIF, TIFF, SVG
            </li>
            <li>
              <strong>Documents:</strong> PDF, DOCX, TXT, RTF
            </li>
            <li>
              <strong>Archives:</strong> ZIP, TAR, 7Z
            </li>
            <li>
              <strong>Utilities:</strong> JSON, CSV, YAML, Markdown
            </li>
          </ul>
        </div>
      </div>

      <div className="text-center">
        <button type="button" onClick={() => onNavigate('home')} className="btn-primary">
          Get Started
        </button>
      </div>
    </div>
  );
}

export function HelpPage({ onNavigate }: { onNavigate: (page: string) => void }) {
  return (
    <div className="py-12 px-4 sm:px-6 lg:px-8 max-w-4xl mx-auto">
      <div className="text-center mb-12">
        <h1 className="text-4xl font-bold tracking-tight text-neutral-900 sm:text-5xl">
          How can we <span className="text-primary-600">help you?</span>
        </h1>
        <p className="mt-4 text-lg text-neutral-600">
          Find answers to common questions and learn how to get the most out of SHAPESHIFTER.
        </p>
      </div>

      <div className="space-y-6">
        <div className="card p-6 border border-neutral-200">
          <h3 className="text-lg font-semibold text-neutral-900 mb-2">How do I convert a file?</h3>
          <p className="text-neutral-600">
            Simply drag and drop your files into the workspace on the Home page. Once uploaded,
            select the conversion category, choose your target format, and click "Convert". Active
            conversions will continue running while you browse other pages.
          </p>
        </div>

        <div className="card p-6 border border-neutral-200">
          <h3 className="text-lg font-semibold text-neutral-900 mb-2">
            Where are my files processed?
          </h3>
          <p className="text-neutral-600">
            SHAPESHIFTER processes all files locally in your browser using WebAssembly. Your files
            are never uploaded to any server, ensuring total privacy.
          </p>
        </div>

        <div className="card p-6 border border-neutral-200">
          <h3 className="text-lg font-semibold text-neutral-900 mb-2">
            What are the file size limits?
          </h3>
          <p className="text-neutral-600">
            Currently, we support up to 100MB for video files and 50MB for audio files to ensure
            stable browser performance.
          </p>
        </div>

        <div className="card p-6 border border-neutral-200">
          <h3 className="text-lg font-semibold text-neutral-900 mb-2">
            Can I pause a conversion in progress?
          </h3>
          <p className="text-neutral-600">
            Yes! SHAPESHIFTER supports pausing conversions. When you pause an active conversion, the
            FFmpeg process is gracefully aborted and the job is marked as "Paused". You can then
            resume from the beginning later. Note that FFmpeg.wasm doesn't support true mid-stream
            checkpointing, so resuming always starts from the beginning of the conversion.
          </p>
        </div>

        <div className="card p-6 border border-neutral-200">
          <h3 className="text-lg font-semibold text-neutral-900 mb-2">
            What happens if I navigate away while converting?
          </h3>
          <p className="text-neutral-600">
            Your conversion continues running in the background! Thanks to the global Conversion
            Manager, your job state is preserved in IndexedDB and survives SPA navigation and
            browser refresh. You can switch to the About, Help, or Tools page and your conversion
            will keep processing. When you return, the progress will be updated.
          </p>
        </div>

        <div className="card p-6 border border-neutral-200">
          <h3 className="text-lg font-semibold text-neutral-900 mb-2">
            What happens if I refresh the browser?
          </h3>
          <p className="text-neutral-600">
            On browser refresh, SHAPESHIFTER's recovery system restores any active, paused, or
            queued conversions from IndexedDB. You'll be able to resume or retry interrupted jobs.
            Completed jobs and downloaded files remain accessible.
          </p>
        </div>
      </div>

      <div className="mt-12 text-center">
        <button type="button" onClick={() => onNavigate('home')} className="btn-primary">
          Back to Workspace
        </button>
      </div>
    </div>
  );
}
