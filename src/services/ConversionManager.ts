/**
 * ConversionManager - Global conversion state management
 *
 * This singleton manages the conversion job queue, active conversions,
 * pause/resume lifecycle, and recovery point persistence across SPA
 * navigation and browser refresh/closure.
 *
 * Key design decisions:
 * 1. State lives in IndexedDB via storageService for persistence across reloads
 * 2. FFmpeg.wasm operations cannot truly be paused mid-execution; "pause" = cancel+queue for retry
 * 3. Active conversions survive SPA navigation because state is globally managed
 * 4. Queued jobs can be paused before they start processing
 * 5. Never reports a paused job as completed - always requires explicit resume/complete
 */

import {
  saveJobToStorage,
  getJobsFromStorage,
  deleteJobFromStorage,
  clearAllStorage,
  PersistentJobData,
} from './storageService';
import { validateConversionSignature } from '../utils/ffmpegEngine';
import { FileInfo } from '../types';

// Job status enumeration
export type JobStatus = 'queued' | 'processing' | 'paused' | 'completed' | 'failed' | 'recoverable';

/**
 * ConversionJob represents a single file conversion task
 */
export class ConversionJob {
  id: string;
  file: File;
  fileInfo: FileInfo;
  targetFormat: string;
  status: JobStatus;
  progress: number;
  error?: string;
  startTime: number;
  completedAt?: number;
  abortController: AbortController | null;
  ffmpegPromise: Promise<Blob | null> | null;
  onComplete?: (outputBlob: Blob | null) => void;
  storedBlob?: Blob; // For pausing/resuming: store intermediate result

  constructor(id: string, file: File, fileInfo: FileInfo, targetFormat: string) {
    this.id = id;
    this.file = file;
    this.fileInfo = fileInfo;
    this.targetFormat = targetFormat;
    this.status = 'queued';
    this.progress = 0;
    this.error = undefined;
    this.startTime = Date.now();
    this.abortController = new AbortController();
    this.ffmpegPromise = null;
  }

  /**
   * Start the conversion process
   */
  async start(): Promise<void> {
    if (this.status !== 'queued') {
      console.warn(`Job ${this.id} is not in queued state, current: ${this.status}`);
      return;
    }

    this.status = 'processing';
    this.startTime = Date.now();
    this.progress = 0;

    // Save initial state to storage
    await this.persistState();
  }

  /**
   * Pause the conversion
   * NOTE: FFmpeg.wasm cannot truly pause mid-execution.
   * This aborts the running FFmpeg process and marks the job as paused,
   * allowing the user to resume from the beginning later.
   * Returns true if pause was initiated, false if job wasn't processing.
   */
  async pause(): Promise<boolean> {
    if (this.status !== 'processing') {
      console.warn(`Job ${this.id} cannot be paused, current status: ${this.status}`);
      return false;
    }

    // Cancel the running FFmpeg execution
    this.abortController?.abort();

    // Mark as paused - not completed
    this.status = 'paused';
    this.progress = Math.min(100, (Date.now() - this.startTime) / 100);

    // Persist the paused state
    await this.persistState();

    console.log(`Job ${this.id} paused (FFmpeg execution aborted, resume from beginning)`);
    return true;
  }

  /**
   * Resume the conversion from the beginning
   * Since FFmpeg.wasm doesn't support mid-stream checkpointing,
   * resume always starts from the beginning.
   * Returns true if resume was initiated, false if job wasn't paused.
   */
  async resume(): Promise<boolean> {
    if (this.status !== 'paused') {
      console.warn(`Job ${this.id} cannot be resumed, current status: ${this.status}`);
      return false;
    }

    // Reset to queued state and start fresh
    this.status = 'queued';
    this.progress = 0;
    this.abortController = new AbortController();
    this.ffmpegPromise = null;

    // Persist the queued state
    await this.persistState();

    // Trigger the start
    await this.start();
    return true;
  }

  /**
   * Cancel the conversion and clean up
   */
  async cancel(): Promise<void> {
    if (this.status === 'completed' || this.status === 'failed') {
      return;
    }

    this.abortController?.abort();

    this.status = 'failed';
    this.error = 'Conversion canceled by user';
    this.progress = 0;

    await this.persistState();
  }

  /**
   * Complete the conversion successfully
   */
  async complete(outputBlob: Blob | null): Promise<void> {
    if (this.status === 'completed' || this.status === 'failed') {
      return;
    }

    // Validate the output blob is a genuine conversion, not original bytes
    if (outputBlob) {
      const sigValidation = await validateConversionSignature(outputBlob, this.targetFormat);
      if (!sigValidation.valid) {
        // Output doesn't match expected format - mark as failed
        this.status = 'failed';
        this.error = sigValidation.error || 'Output signature validation failed';
        await this.persistState();
        console.error(`Job ${this.id}: Output signature invalid - ${this.error}`);
        return;
      }
    }

    this.status = 'completed';
    this.progress = 100;
    this.completedAt = Date.now();

    // Store the output blob for later download
    if (outputBlob) {
      this.storedBlob = outputBlob;
    }

    await this.persistState();

    // Execute completion callback if provided
    if (this.onComplete) {
      this.onComplete(outputBlob);
    }

    console.log(`Job ${this.id} completed successfully`);
  }

  /**
   * Fail the conversion with an error
   */
  async fail(error: string): Promise<void> {
    this.status = 'failed';
    this.error = error;
    this.progress = 0;
    await this.persistState();

    if (this.onComplete) {
      this.onComplete(null);
    }

    console.error(`Job ${this.id} failed: ${error}`);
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
      createdAt: this.startTime,
    };

    await saveJobToStorage(jobData);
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
      recoverable: 'Recoverable',
    };
    return statusMap[this.status] || this.status;
  }

  /**
   * Get the status color class for UI theming
   */
  getStatusColor(): string {
    const colorMap: Record<JobStatus, string> = {
      queued: 'bg-gray-200 text-gray-600',
      processing: 'bg-blue-500 text-white',
      paused: 'bg-yellow-500 text-neutral-950',
      completed: 'bg-green-500 text-white',
      failed: 'bg-red-500 text-white',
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
  // Map event name to array of listener callbacks
  private eventListeners: Map<string, Function[]> = new Map();

  private constructor() {
    // Load any recovered jobs from storage on initialization
    this.recoverJobsFromStorage().then(() => {
      // Fire recovery complete event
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
   * Recover jobs from IndexedDB storage on app start
   */
  private async recoverJobsFromStorage(): Promise<void> {
    try {
      const storedJobs = await getJobsFromStorage();
      for (const stored of storedJobs) {
        if (stored.fileBlob) {
          // Reconstruct File from stored Blob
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
          job.status = stored.status === 'processing' || stored.status === 'paused' || stored.status === 'queued' ? 'recoverable' : stored.status;
          job.progress = stored.progress || 0;
          job.error = stored.error;
          if (stored.outputBlob) {
            job.storedBlob = stored.outputBlob;
          }

          this.jobs.set(stored.id, job);

          // Update stored status to recoverable if interrupted
          if (stored.status === 'paused' || stored.status === 'processing' || stored.status === 'queued') {
            await job.persistState();
          }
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
  public on(
    event: 'recoveryComplete',
    callback: (jobs: ConversionJob[]) => void
  ): () => void;
  public on(
    event: string,
    callback: Function
  ): () => void {
    if (!this.eventListeners.has(event)) {
      this.eventListeners.set(event, []);
    }
    this.eventListeners.get(event)!.push(callback);

    // Return unsubscribe function
    return () => {
      const listeners = this.eventListeners.get(event)!;
      this.eventListeners.set(event, listeners.filter(cb => cb !== callback));
    };
  }

  /**
   * Fire an event to all listeners
   */
  private fireEvent(
    event: string,
    data?: any
  ): void {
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
   * Create a new conversion job
   */
  public createJob(file: File, fileInfo: FileInfo, targetFormat: string): ConversionJob {
    const id = `${file.name}-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
    const job = new ConversionJob(id, file, fileInfo, targetFormat);

    this.jobs.set(id, job);

    // Persist the new job to storage
    job.persistState().catch(err => console.error(`Failed to persist new job ${id}:`, err));

    // Fire job created event
    this.fireEvent('jobStatusChange', job);

    return job;
  }

  /**
   * Get a job by ID
   */
  public getJob(id: string): ConversionJob | undefined {
    return this.jobs.get(id);
  }

  /**
   * Get all current jobs
   */
  public getAllJobs(): ConversionJob[] {
    return Array.from(this.jobs.values());
  }

  /**
   * Get all jobs by status
   */
  public getJobsByStatus(status: JobStatus): ConversionJob[] {
    return Array.from(this.jobs.values()).filter(job => job.status === status);
  }

  /**
   * Pause a running job
   * Returns true if pause was initiated, false if job wasn't processing
   */
  public async pauseJob(id: string): Promise<boolean> {
    const job = this.jobs.get(id);
    if (!job) {
      console.warn(`Job ${id} not found`);
      return false;
    }

    const canPause = await job.pause();
    if (canPause) {
      this.fireEvent('jobPaused', job);
    }
    return canPause;
  }

  /**
   * Resume a paused job
   * Returns true if resume was initiated
   */
  public async resumeJob(id: string): Promise<boolean> {
    const job = this.jobs.get(id);
    if (!job) {
      console.warn(`Job ${id} not found`);
      return false;
    }

    const canResume = await job.resume();
    if (canResume) {
      // Fire status change events
      this.fireEvent('jobStatusChange', job);
    }
    return canResume;
  }

  /**
   * Cancel a job
   */
  public async cancelJob(id: string): Promise<boolean> {
    const job = this.jobs.get(id);
    if (!job) {
      console.warn(`Job ${id} not found`);
      return false;
    }

    await job.cancel();
    this.fireEvent('jobFailed', job);
    return true;
  }

  /**
   * Complete a job with output blob
   */
  public async completeJob(id: string, outputBlob: Blob | null): Promise<boolean> {
    const job = this.jobs.get(id);
    if (!job) {
      console.warn(`Job ${id} not found`);
      return false;
    }

    await job.complete(outputBlob);
    this.fireEvent('jobStatusChange', job);
    this.fireEvent('jobComplete', job);

    // Clean up completed job from in-memory map after a delay
    // (keep it for recovery but don't block memory)
    setTimeout(() => {
      this.jobs.delete(id);
    }, 30000);

    return true;
  }

  /**
   * Remove a job from the manager
   */
  public removeJob(id: string): void {
    const job = this.jobs.get(id);
    this.jobs.delete(id);
    deleteJobFromStorage(id).catch(err =>
      console.error(`Failed to delete job ${id} from storage:`, err)
    );
    this.fireEvent('jobStatusChange', job || ({} as ConversionJob));
  }

  /**
   * Clear all jobs and storage (for app reset / cleanup)
   */
  public async clearAll(): Promise<void> {
    // Cancel all active jobs first
    const activeJobs = this.getJobsByStatus('processing');
    for (const job of activeJobs) {
      await job.cancel();
    }

    // Clear all storage
    await clearAllStorage();

    // Clear in-memory jobs
    this.jobs.clear();

    // Fire events
    this.fireEvent('recoveryComplete', this.getAllJobs());
  }
}

/**
 * Hook for React components to use the ConversionManager
 * Provides React-friendly access to conversion state and controls
 */
export function useConversionManager() {
  const manager = ConversionManager.getInstance();

  return {
    // State
    allJobs: manager.getAllJobs(),
    jobsByStatus: {
      queued: manager.getJobsByStatus('queued'),
      processing: manager.getJobsByStatus('processing'),
      paused: manager.getJobsByStatus('paused'),
      completed: manager.getJobsByStatus('completed'),
      failed: manager.getJobsByStatus('failed'),
    },
    // Actions
    createJob: (file: File, fileInfo: FileInfo, targetFormat: string) => {
      return manager.createJob(file, fileInfo, targetFormat);
    },
    pauseJob: (id: string) => manager.pauseJob(id),
    resumeJob: (id: string) => manager.resumeJob(id),
    cancelJob: (id: string) => manager.cancelJob(id),
    completeJob: (id: string, outputBlob: Blob | null) => manager.completeJob(id, outputBlob),
    removeJob: (id: string) => manager.removeJob(id),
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
