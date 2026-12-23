/**
 * ConversionManager - Global conversion state management
 *
 * This singleton manages the conversion job queue, active conversions,
 * pause/resume lifecycle, and recovery point persistence across SPA
 * navigation and browser refresh/closure.
 *
 * Key design decisions:
 * 1. State lives in IndexedDB via storageService for persistence across reloads
 * 2. Jobs run sequentially (FIFO) to keep FFmpeg.wasm memory usage stable
 * 3. FFmpeg.wasm cannot truly be paused mid-execution; "pause" aborts the current
 *    operation and allows resuming from the beginning with the preserved input file
 * 4. Active conversions survive SPA navigation because state is globally managed
 * 5. Queued jobs can be paused before they start processing
 * 6. Completed/failed/canceled states are preserved across reloads
 */

import {
  saveJobToStorage,
  getJobsFromStorage,
  deleteJobFromStorage,
  clearAllStorage,
  PersistentJobData,
} from './storageService';
import { validateConversionSignature, processWithFFmpeg } from '../utils/ffmpegEngine';
import { FileInfo } from '../types';
import { getOutputFileName } from '../utils/fileUtils';
import { useState, useEffect } from 'react';

// Job status enumeration
export type JobStatus =
  'queued' | 'processing' | 'paused' | 'completed' | 'failed' | 'canceled' | 'recoverable';

/**
 * ConversionJob represents a single file conversion task
 */
export class ConversionJob {
  id: string;
  file: File;
  fileInfo: FileInfo;
  targetFormat: string;
  outputName: string;
  status: JobStatus;
  progress: number;
  error?: string;
  createdAt: number;
  startTime: number;
  completedAt?: number;
  abortController: AbortController | null;
  storedBlob?: Blob; // Output of a completed conversion
  private downloadUrl: string | null = null;
  private downloadUrlBlob: Blob | null = null;
  onStatusChange?: (job: ConversionJob) => void;
  removed = false;

  constructor(id: string, file: File, fileInfo: FileInfo, targetFormat: string) {
    this.id = id;
    this.file = file;
    this.fileInfo = fileInfo;
    this.targetFormat = targetFormat;
    this.outputName = getOutputFileName(file.name, targetFormat);
    this.status = 'queued';
    this.progress = 0;
    this.error = undefined;
    this.createdAt = Date.now();
    this.startTime = this.createdAt;
    this.abortController = null;
  }

  /**
   * Execute one conversion attempt. Queue ordering is controlled by ConversionManager.
   */
  async start(): Promise<void> {
    if (this.status !== 'queued' || this.removed) {
      return;
    }

    this.status = 'processing';
    this.startTime = Date.now();
    this.progress = 0;
    this.error = undefined;
    this.abortController = new AbortController();

    await this.persistState();
    this.onStatusChange?.(this);

    // Job may have been paused, canceled or removed while persisting
    if (this.removed || this.status !== 'processing') {
      return;
    }

    try {
      const blob = await processWithFFmpeg(
        this.file,
        this.targetFormat,
        this.fileInfo.category,
        () => {
          // Cancellation is handled via the job status check below
        },
        progress => {
          if (this.removed || this.status !== 'processing') return;
          this.progress = progress;
          this.onStatusChange?.(this);
        },
        this.abortController.signal
      );

      if (this.removed || this.status !== 'processing') {
        // Job was paused, canceled or removed during FFmpeg execution
        return;
      }

      if (blob) {
        await this.complete(blob);
      } else {
        await this.fail('Conversion failed or was canceled');
      }
    } catch (err) {
      if (this.removed || this.status !== 'processing') {
        // Aborted on purpose; do not overwrite paused/canceled state
        return;
      }
      console.error(`Conversion job ${this.id} failed:`, err);
      await this.fail((err as Error)?.message || 'An unexpected error occurred during conversion');
    }
  }

  /**
   * Complete the conversion successfully
   */
  async complete(outputBlob: Blob | null): Promise<void> {
    if (this.removed || this.status !== 'processing') {
      return;
    }

    if (outputBlob) {
      const sigValidation = await validateConversionSignature(outputBlob, this.targetFormat);
      if (this.removed || this.status !== 'processing') {
        return;
      }
      if (!sigValidation.valid) {
        await this.fail(sigValidation.error || 'Output signature validation failed');
        return;
      }
      this.revokeDownloadUrl();
      this.storedBlob = outputBlob;
    }

    this.status = 'completed';
    this.progress = 100;
    this.completedAt = Date.now();
    this.error = undefined;

    await this.persistState();
    this.onStatusChange?.(this);
  }

  /**
   * Fail the conversion
   */
  async fail(error: string): Promise<void> {
    if (this.removed || this.status !== 'processing') return;

    this.status = 'failed';
    this.error = error;
    this.progress = 0;

    await this.persistState();
    this.onStatusChange?.(this);
  }

  /**
   * Persist job state to IndexedDB
   */
  public async persistState(): Promise<void> {
    const jobData: PersistentJobData = {
      id: this.id,
      fileName: this.file.name,
      fileSize: this.file.size,
      fileType: this.file.type || 'application/octet-stream',
      category: this.fileInfo.category,
      targetFormat: this.targetFormat,
      status: this.status,
      progress: this.progress,
      error: this.error,
      fileBlob: this.file,
      outputBlob: this.storedBlob,
      outputName: this.outputName,
      createdAt: this.createdAt,
      completedAt: this.completedAt,
    };

    await saveJobToStorage(jobData);
  }

  /**
   * Output file name derived from the original file and target format
   */
  getOutputFileName(): string {
    return this.outputName || getOutputFileName(this.file.name, this.targetFormat);
  }

  /**
   * Object URL for the completed output blob (cached, revoked on cleanup)
   */
  getDownloadUrl(): string | null {
    if (!this.storedBlob) return null;
    if (this.downloadUrl && this.downloadUrlBlob === this.storedBlob) {
      return this.downloadUrl;
    }
    this.revokeDownloadUrl();
    this.downloadUrlBlob = this.storedBlob;
    this.downloadUrl = URL.createObjectURL(this.storedBlob);
    return this.downloadUrl;
  }

  /**
   * Release the cached download object URL
   */
  revokeDownloadUrl(): void {
    if (this.downloadUrl) {
      URL.revokeObjectURL(this.downloadUrl);
    }
    this.downloadUrl = null;
    this.downloadUrlBlob = null;
  }

  /**
   * Get the current job status for UI display
   */
  getStatusDisplay(): string {
    const statusMap: Record<JobStatus, string> = {
      queued: 'Queued',
      processing: 'Processing',
      paused: 'Paused',
      completed: 'Completed',
      failed: 'Failed',
      canceled: 'Canceled',
      recoverable: 'Recoverable',
    };
    return statusMap[this.status] || this.status;
  }

  /**
   * Get the status color class for UI theming
   */
  getStatusColor(): string {
    const colorMap: Record<JobStatus, string> = {
      queued: 'bg-neutral-200 text-neutral-700',
      processing: 'bg-blue-500 text-white',
      paused: 'bg-yellow-500 text-neutral-950',
      completed: 'bg-green-500 text-white',
      failed: 'bg-red-500 text-white',
      canceled: 'bg-neutral-400 text-white',
      recoverable: 'bg-purple-500 text-white',
    };
    return colorMap[this.status] || colorMap.queued;
  }
}

/**
 * ConversionManager - Singleton managing all conversion jobs
 * State survives SPA navigation and browser refresh via IndexedDB
 */
export class ConversionManager {
  private static instance: ConversionManager;
  private jobs: Map<string, ConversionJob> = new Map();
  private queue: string[] = [];
  private activeJobId: string | null = null;
  private isDrainingQueue = false;
  private eventListeners: Map<string, Array<(data: unknown) => void>> = new Map();

  private constructor() {
    void this.recoverJobsFromStorage().then(() => {
      this.fireEvent('recoveryComplete', this.getAllJobs());
    });
  }

  /**
   * Get the singleton instance
   */
  public static getInstance(): ConversionManager {
    if (!ConversionManager.instance) {
      ConversionManager.instance = new ConversionManager();
    }
    return ConversionManager.instance;
  }

  /**
   * Recover jobs from IndexedDB storage on app start.
   * Completed, failed and canceled jobs keep their final state; interrupted
   * jobs return to queued/paused and are not auto-started until the user asks.
   */
  private async recoverJobsFromStorage(): Promise<void> {
    try {
      const storedJobs = await getJobsFromStorage();
      storedJobs.sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));

      for (const stored of storedJobs) {
        if (!stored.fileBlob) continue;

        const file = new File([stored.fileBlob], stored.fileName, {
          type: stored.fileType || 'application/octet-stream',
          lastModified: stored.createdAt,
        });

        const fileInfo: FileInfo = {
          id: stored.id,
          file,
          name: stored.fileName,
          size: stored.fileSize,
          type: stored.fileType || 'application/octet-stream',
          lastModified: stored.createdAt,
          category: stored.category,
        };

        const job = new ConversionJob(stored.id, file, fileInfo, stored.targetFormat);
        job.createdAt = stored.createdAt || job.createdAt;
        job.outputName =
          stored.outputName || getOutputFileName(stored.fileName, stored.targetFormat);
        job.progress = stored.progress || 0;
        job.error = stored.error;
        job.completedAt = stored.completedAt;
        if (stored.outputBlob) {
          job.storedBlob = stored.outputBlob;
        }

        switch (stored.status) {
          case 'completed':
            job.status = 'completed';
            job.progress = 100;
            break;
          case 'paused':
            job.status = 'paused';
            break;
          case 'failed':
            job.status = 'failed';
            break;
          case 'canceled':
            job.status = 'canceled';
            break;
          case 'queued':
          case 'processing':
          case 'recoverable':
          default:
            job.status = 'queued';
            break;
        }

        job.onStatusChange = j => this.fireEvent('jobStatusChange', j);
        this.jobs.set(stored.id, job);

        // Interrupted jobs are queued again after reload; persist that fact
        if (stored.status === 'processing' || stored.status === 'recoverable') {
          await job.persistState();
        }
      }
    } catch (err) {
      console.error('Failed to recover jobs from storage:', err);
    }
  }

  /**
   * Subscribe to job events
   */
  public on(
    event: 'jobStatusChange' | 'jobComplete' | 'jobFailed' | 'jobPaused',
    callback: (job: ConversionJob) => void
  ): () => void;
  public on(event: 'recoveryComplete', callback: (jobs: ConversionJob[]) => void): () => void;
  public on(event: string, callback: (...args: never[]) => void): () => void {
    if (!this.eventListeners.has(event)) {
      this.eventListeners.set(event, []);
    }
    this.eventListeners.get(event)!.push(callback as unknown as (data: unknown) => void);

    return () => {
      const listeners = this.eventListeners.get(event) || [];
      this.eventListeners.set(
        event,
        listeners.filter(cb => cb !== callback)
      );
    };
  }

  /**
   * Fire an event to all listeners
   */
  private fireEvent(event: string, data?: unknown): void {
    const listeners = this.eventListeners.get(event) || [];
    for (const listener of listeners) {
      try {
        listener(data);
      } catch (err) {
        console.error(`Error in ${event} listener:`, err);
      }
    }
  }

  /**
   * Add a job to the processing queue and start draining if idle.
   */
  private enqueueJob(id: string, front = false): void {
    this.queue = this.queue.filter(queuedId => queuedId !== id);
    if (front) {
      this.queue.unshift(id);
    } else {
      this.queue.push(id);
    }
    void this.drainQueue();
  }

  /**
   * Process queued jobs strictly one at a time.
   */
  private async drainQueue(): Promise<void> {
    if (this.isDrainingQueue) return;
    this.isDrainingQueue = true;

    try {
      while (!this.activeJobId) {
        let next: ConversionJob | undefined;
        while (this.queue.length > 0) {
          const nextId = this.queue.shift()!;
          const candidate = this.jobs.get(nextId);
          if (candidate && candidate.status === 'queued') {
            next = candidate;
            break;
          }
        }
        if (!next) break;

        this.activeJobId = next.id;
        await next.start();

        if (next.status === 'completed') {
          this.fireEvent('jobComplete', next);
        } else if (next.status === 'failed') {
          this.fireEvent('jobFailed', next);
        }

        if (this.activeJobId === next.id) {
          this.activeJobId = null;
        }
      }
    } finally {
      this.isDrainingQueue = false;
    }
  }

  /**
   * Create a new conversion job and queue it for sequential processing.
   * If a job already exists for this file, the existing job is returned.
   */
  public createJob(file: File, fileInfo: FileInfo, targetFormat: string): ConversionJob {
    const id = fileInfo.id;
    const existing = this.jobs.get(id);
    if (existing) {
      return existing;
    }

    const job = new ConversionJob(id, file, fileInfo, targetFormat);
    job.onStatusChange = j => this.fireEvent('jobStatusChange', j);

    this.jobs.set(id, job);
    job.persistState().catch(err => console.error(`Failed to persist new job ${id}:`, err));
    this.fireEvent('jobStatusChange', job);

    this.enqueueJob(id);
    return job;
  }

  /**
   * Get a job by ID
   */
  public getJob(id: string): ConversionJob | undefined {
    return this.jobs.get(id);
  }

  /**
   * Get all current jobs ordered by creation time
   */
  public getAllJobs(): ConversionJob[] {
    return Array.from(this.jobs.values()).sort((a, b) => a.createdAt - b.createdAt);
  }

  /**
   * Get all jobs by status
   */
  public getJobsByStatus(status: JobStatus): ConversionJob[] {
    return this.getAllJobs().filter(job => job.status === status);
  }

  /**
   * Whether a job is currently waiting in the live queue or actively processing
   */
  public isJobScheduled(id: string): boolean {
    return this.activeJobId === id || this.queue.includes(id);
  }

  /**
   * Start a specific queued job (used for recovered/idle queued jobs).
   */
  public startJob(id: string): Promise<boolean> {
    const job = this.jobs.get(id);
    if (!job || job.status !== 'queued') return Promise.resolve(false);
    this.enqueueJob(id);
    return Promise.resolve(true);
  }

  /**
   * Start every queued job that is not already scheduled.
   */
  public startAllQueued(): number {
    let count = 0;
    for (const job of this.getAllJobs()) {
      if (job.status === 'queued' && !this.isJobScheduled(job.id)) {
        this.queue.push(job.id);
        count++;
      }
    }
    if (count > 0) {
      void this.drainQueue();
    }
    return count;
  }

  /**
   * Pause a running or queued job. Progress of a running job is preserved.
   */
  public async pauseJob(id: string): Promise<boolean> {
    const job = this.jobs.get(id);
    if (!job) return false;

    if (job.status === 'queued') {
      this.queue = this.queue.filter(queuedId => queuedId !== id);
      job.status = 'paused';
      await job.persistState();
      job.onStatusChange?.(job);
      this.fireEvent('jobPaused', job);
      return true;
    }

    if (job.status === 'processing') {
      job.status = 'paused';
      job.abortController?.abort();
      await job.persistState();
      job.onStatusChange?.(job);
      this.fireEvent('jobPaused', job);
      return true;
    }

    return false;
  }

  /**
   * Resume a paused job (restarts from the beginning; FFmpeg.wasm has no checkpoints)
   */
  public async resumeJob(id: string, targetFormat?: string): Promise<boolean> {
    const job = this.jobs.get(id);
    if (!job || job.status !== 'paused') return false;

    if (targetFormat) {
      const normalized = targetFormat.toLowerCase();
      if (normalized !== job.targetFormat) {
        job.targetFormat = normalized;
        job.outputName = getOutputFileName(job.file.name, normalized);
      }
    }

    job.status = 'queued';
    job.progress = 0;
    job.error = undefined;
    job.abortController = null;

    await job.persistState();
    job.onStatusChange?.(job);
    this.enqueueJob(id);
    return true;
  }

  /**
   * Cancel a job. Canceled jobs remain in the list and can be retried or removed.
   */
  public async cancelJob(id: string): Promise<boolean> {
    const job = this.jobs.get(id);
    if (!job) return false;
    if (job.status === 'completed' || job.status === 'failed' || job.status === 'canceled') {
      return false;
    }

    this.queue = this.queue.filter(queuedId => queuedId !== id);
    const wasProcessing = job.status === 'processing';
    job.status = 'canceled';
    job.error = 'Conversion canceled';
    job.progress = 0;
    if (wasProcessing) {
      job.abortController?.abort();
    }

    await job.persistState();
    job.onStatusChange?.(job);
    return true;
  }

  /**
   * Retry a failed/canceled/completed job, optionally with a new target format.
   */
  public async retryJob(id: string, targetFormat?: string): Promise<boolean> {
    const job = this.jobs.get(id);
    if (!job) return false;
    if (job.status === 'processing' || job.status === 'queued') return false;

    if (targetFormat) {
      const normalized = targetFormat.toLowerCase();
      if (normalized !== job.targetFormat) {
        job.targetFormat = normalized;
        job.outputName = getOutputFileName(job.file.name, normalized);
      }
    }

    job.status = 'queued';
    job.progress = 0;
    job.error = undefined;
    job.completedAt = undefined;
    job.revokeDownloadUrl();
    job.storedBlob = undefined;
    job.abortController = null;

    await job.persistState();
    job.onStatusChange?.(job);
    this.enqueueJob(id);
    return true;
  }

  /**
   * Complete a job with output blob
   */
  public async completeJob(id: string, outputBlob: Blob | null): Promise<boolean> {
    const job = this.jobs.get(id);
    if (!job) return false;

    await job.complete(outputBlob);
    return true;
  }

  /**
   * Remove a job from the manager (aborting it if it is still active)
   */
  public removeJob(id: string): Promise<void> {
    const job = this.jobs.get(id);
    if (!job) return Promise.resolve();

    job.removed = true;
    this.queue = this.queue.filter(queuedId => queuedId !== id);
    if (job.status === 'processing') {
      job.status = 'canceled';
      job.abortController?.abort();
    }
    job.revokeDownloadUrl();
    this.jobs.delete(id);
    deleteJobFromStorage(id).catch(err =>
      console.error(`Failed to delete job ${id} from storage:`, err)
    );
    this.fireEvent('jobStatusChange', job);
    this.fireEvent('recoveryComplete', this.getAllJobs());
    return Promise.resolve();
  }

  /**
   * Remove all completed jobs
   */
  public clearCompleted(): number {
    const completed = this.getJobsByStatus('completed');
    for (const job of completed) {
      job.revokeDownloadUrl();
      this.jobs.delete(job.id);
      deleteJobFromStorage(job.id).catch(err =>
        console.error(`Failed to delete job ${job.id} from storage:`, err)
      );
    }
    if (completed.length > 0) {
      this.fireEvent('recoveryComplete', this.getAllJobs());
    }
    return completed.length;
  }

  /**
   * Clear all jobs and storage, aborting anything currently running
   */
  public async clearAll(): Promise<void> {
    for (const job of this.jobs.values()) {
      job.removed = true;
      if (job.status === 'processing') {
        job.abortController?.abort();
      }
      job.revokeDownloadUrl();
      job.status = 'canceled';
    }
    this.queue = [];
    await clearAllStorage();
    this.jobs.clear();
    this.fireEvent('recoveryComplete', []);
  }
}

/**
 * Hook for React components to use the ConversionManager.
 * Reactive: re-renders on job status changes and recovery completion.
 */
export function useConversionManager() {
  const manager = ConversionManager.getInstance();
  const [, setTick] = useState(0);

  useEffect(() => {
    const unsubStatus = manager.on('jobStatusChange', () => {
      setTick(tick => tick + 1);
    });
    const unsubRecovery = manager.on('recoveryComplete', () => {
      setTick(tick => tick + 1);
    });
    return () => {
      unsubStatus();
      unsubRecovery();
    };
  }, [manager]);

  return {
    // State
    allJobs: manager.getAllJobs(),
    jobsByStatus: {
      queued: manager.getJobsByStatus('queued'),
      processing: manager.getJobsByStatus('processing'),
      paused: manager.getJobsByStatus('paused'),
      completed: manager.getJobsByStatus('completed'),
      failed: manager.getJobsByStatus('failed'),
      canceled: manager.getJobsByStatus('canceled'),
    },
    // Actions
    createJob: (file: File, fileInfo: FileInfo, targetFormat: string) =>
      manager.createJob(file, fileInfo, targetFormat),
    startJob: (id: string) => manager.startJob(id),
    startAllQueued: () => manager.startAllQueued(),
    isJobScheduled: (id: string) => manager.isJobScheduled(id),
    pauseJob: (id: string) => manager.pauseJob(id),
    resumeJob: (id: string, targetFormat?: string) => manager.resumeJob(id, targetFormat),
    cancelJob: (id: string) => manager.cancelJob(id),
    retryJob: (id: string, targetFormat?: string) => manager.retryJob(id, targetFormat),
    completeJob: (id: string, outputBlob: Blob | null) => manager.completeJob(id, outputBlob),
    removeJob: (id: string) => manager.removeJob(id),
    clearCompleted: () => manager.clearCompleted(),
    clearAll: () => manager.clearAll(),
    getJob: (id: string) => manager.getJob(id),
    // Events
    onJobStatusChange: (callback: (job: ConversionJob) => void) =>
      manager.on('jobStatusChange', callback),
    onJobComplete: (callback: (job: ConversionJob) => void) => manager.on('jobComplete', callback),
    onJobFailed: (callback: (job: ConversionJob) => void) => manager.on('jobFailed', callback),
    onJobPaused: (callback: (job: ConversionJob) => void) => manager.on('jobPaused', callback),
    onRecoveryComplete: (callback: (jobs: ConversionJob[]) => void) =>
      manager.on('recoveryComplete', (jobs: ConversionJob[]) => callback(jobs)),
  };
}
