import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type { processWithFFmpeg as ProcessWithFFmpegFn } from '../utils/ffmpegEngine';
import type { validateConversionSignature as ValidateSignatureFn } from '../utils/ffmpegEngine';
import type { FileCategory, FileInfo } from '../types';

const mocks = vi.hoisted(() => ({
  processWithFFmpeg: vi.fn<
    Parameters<typeof ProcessWithFFmpegFn>,
    ReturnType<typeof ProcessWithFFmpegFn>
  >(),
  validateConversionSignature: vi.fn<
    Parameters<typeof ValidateSignatureFn>,
    ReturnType<typeof ValidateSignatureFn>
  >(),
  saveJobToStorage: vi.fn().mockResolvedValue(undefined),
  getJobsFromStorage: vi.fn().mockResolvedValue([]),
  deleteJobFromStorage: vi.fn().mockResolvedValue(undefined),
  clearAllStorage: vi.fn().mockResolvedValue(undefined),
}));

vi.mock('../utils/ffmpegEngine', () => ({
  processWithFFmpeg: mocks.processWithFFmpeg,
  validateConversionSignature: mocks.validateConversionSignature,
}));

vi.mock('./storageService', () => ({
  saveJobToStorage: mocks.saveJobToStorage,
  getJobsFromStorage: mocks.getJobsFromStorage,
  deleteJobFromStorage: mocks.deleteJobFromStorage,
  clearAllStorage: mocks.clearAllStorage,
}));

import { ConversionManager } from './ConversionManager';

interface DeferredCall {
  resolve: (blob: Blob | null) => void;
  reject: (error: unknown) => void;
  onProgress?: (progress: number) => void;
  signal?: AbortSignal;
}

function createDeferredCalls() {
  const calls: DeferredCall[] = [];
  mocks.processWithFFmpeg.mockImplementation(
    (_file, _targetFormat, _category, _onCanceled, onProgress, signal) => {
      return new Promise<Blob | null>((resolve, reject) => {
        calls.push({ resolve, reject, onProgress, signal });
      });
    }
  );
  return calls;
}

function makeFileInfo(id: string, category: FileCategory = 'video'): FileInfo {
  const name = `${id}.mp4`;
  const file = new File([new Uint8Array([1, 2, 3, 4])], name, { type: 'video/mp4' });
  return {
    file,
    id,
    name,
    size: file.size,
    type: file.type,
    lastModified: Date.now(),
    category,
  };
}

describe('ConversionManager', () => {
  const manager = ConversionManager.getInstance();

  beforeEach(() => {
    mocks.processWithFFmpeg.mockReset();
    mocks.validateConversionSignature.mockReset();
    mocks.validateConversionSignature.mockResolvedValue({ valid: true });
    mocks.saveJobToStorage.mockResolvedValue(undefined);
    mocks.getJobsFromStorage.mockResolvedValue([]);
    mocks.deleteJobFromStorage.mockResolvedValue(undefined);
    mocks.clearAllStorage.mockResolvedValue(undefined);
  });

  afterEach(async () => {
    await manager.clearAll();
  });

  it('processes multiple queued jobs sequentially with independent progress', async () => {
    const calls = createDeferredCalls();
    const info1 = makeFileInfo('file-1');
    const info2 = makeFileInfo('file-2');
    const job1 = manager.createJob(info1.file, info1, 'webm');
    const job2 = manager.createJob(info2.file, info2, 'webm');

    await vi.waitFor(() => expect(calls).toHaveLength(1));
    expect(job1.status).toBe('processing');
    expect(job2.status).toBe('queued');
    expect(mocks.processWithFFmpeg).toHaveBeenCalledTimes(1);

    calls[0].onProgress?.(35);
    expect(job1.progress).toBe(35);
    expect(job2.progress).toBe(0);

    calls[0].resolve(new Blob(['one'], { type: 'video/webm' }));
    await vi.waitFor(() => expect(job1.status).toBe('completed'));
    await vi.waitFor(() => expect(job2.status).toBe('processing'));

    expect(job1.progress).toBe(100);
    expect(job2.progress).toBe(0);
    expect(mocks.processWithFFmpeg).toHaveBeenCalledTimes(2);

    calls[1].onProgress?.(80);
    expect(job1.progress).toBe(100);
    expect(job2.progress).toBe(80);

    calls[1].resolve(new Blob(['two'], { type: 'video/webm' }));
    await vi.waitFor(() => expect(job2.status).toBe('completed'));
    expect(job2.progress).toBe(100);
    expect(job1.outputName).toBe('file-1.webm');
    expect(job2.outputName).toBe('file-2.webm');
  });

  it('pauses a running job without losing progress and resumes it at the back of the queue', async () => {
    const calls = createDeferredCalls();
    const info1 = makeFileInfo('pause-1');
    const info2 = makeFileInfo('pause-2');
    const job1 = manager.createJob(info1.file, info1, 'webm');
    const job2 = manager.createJob(info2.file, info2, 'webm');

    await vi.waitFor(() => expect(calls).toHaveLength(1));
    calls[0].onProgress?.(42);
    expect(job1.progress).toBe(42);

    await manager.pauseJob(job1.id);
    expect(job1.status).toBe('paused');
    expect(job1.progress).toBe(42);
    expect(calls[0].signal?.aborted).toBe(true);

    // The aborted FFmpeg run returns null; paused job stays paused and job2 starts
    calls[0].resolve(null);
    await vi.waitFor(() => expect(job2.status).toBe('processing'));
    expect(job1.status).toBe('paused');
    expect(mocks.processWithFFmpeg).toHaveBeenCalledTimes(2);

    calls[1].resolve(new Blob(['two'], { type: 'video/webm' }));
    await vi.waitFor(() => expect(job2.status).toBe('completed'));

    await manager.resumeJob(job1.id);
    await vi.waitFor(() => expect(calls).toHaveLength(3));
    expect(job1.status).toBe('processing');
    expect(job1.progress).toBe(0);

    calls[2].onProgress?.(60);
    expect(job1.progress).toBe(60);
    calls[2].resolve(new Blob(['one'], { type: 'video/webm' }));
    await vi.waitFor(() => expect(job1.status).toBe('completed'));
    expect(job1.progress).toBe(100);
  });

  it('can pause a queued job before it starts', async () => {
    const calls = createDeferredCalls();
    const info1 = makeFileInfo('queued-1');
    const info2 = makeFileInfo('queued-2');
    const job1 = manager.createJob(info1.file, info1, 'webm');
    const job2 = manager.createJob(info2.file, info2, 'webm');

    await vi.waitFor(() => expect(calls).toHaveLength(1));

    await manager.pauseJob(job2.id);
    expect(job2.status).toBe('paused');

    calls[0].resolve(new Blob(['one'], { type: 'video/webm' }));
    await vi.waitFor(() => expect(job1.status).toBe('completed'));
    await new Promise(resolve => setTimeout(resolve, 0));

    expect(mocks.processWithFFmpeg).toHaveBeenCalledTimes(1);
    expect(job2.status).toBe('paused');

    await manager.resumeJob(job2.id);
    await vi.waitFor(() => expect(calls).toHaveLength(2));
    calls[1].resolve(new Blob(['two'], { type: 'video/webm' }));
    await vi.waitFor(() => expect(job2.status).toBe('completed'));
  });

  it('cancels a running job and retries it with a fresh abort signal', async () => {
    const calls = createDeferredCalls();
    const info = makeFileInfo('cancel-1');
    const job = manager.createJob(info.file, info, 'webm');

    await vi.waitFor(() => expect(calls).toHaveLength(1));
    const firstSignal = calls[0].signal;

    await manager.cancelJob(job.id);
    expect(job.status).toBe('canceled');
    expect(job.error).toBe('Conversion canceled');
    expect(firstSignal?.aborted).toBe(true);

    calls[0].resolve(null);
    await new Promise(resolve => setTimeout(resolve, 0));
    expect(job.status).toBe('canceled');

    await manager.retryJob(job.id);
    await vi.waitFor(() => expect(calls).toHaveLength(2));
    expect(job.status).toBe('processing');
    expect(job.error).toBeUndefined();
    expect(calls[1].signal).not.toBe(firstSignal);
    expect(calls[1].signal?.aborted).toBe(false);

    calls[1].resolve(new Blob(['retried'], { type: 'video/webm' }));
    await vi.waitFor(() => expect(job.status).toBe('completed'));
  });

  it('updates the target format when retrying with a different format', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const calls = createDeferredCalls();
      const info = makeFileInfo('retry-format');
      const job = manager.createJob(info.file, info, 'webm');

      await vi.waitFor(() => expect(calls).toHaveLength(1));
      calls[0].reject(new Error('temporary failure'));
      await vi.waitFor(() => expect(job.status).toBe('failed'));

      await manager.retryJob(job.id, 'mp4');
      expect(job.targetFormat).toBe('mp4');
      expect(job.outputName).toBe('retry-format.mp4');

      await vi.waitFor(() => expect(calls).toHaveLength(2));
      calls[1].resolve(new Blob(['mp4'], { type: 'video/mp4' }));
      await vi.waitFor(() => expect(job.status).toBe('completed'));
    } finally {
      errorSpy.mockRestore();
    }
  });

  it('updates the target format when resuming a paused job with a different format', async () => {
    const calls = createDeferredCalls();
    const info = makeFileInfo('resume-format');
    const job = manager.createJob(info.file, info, 'webm');

    await vi.waitFor(() => expect(calls).toHaveLength(1));
    await manager.pauseJob(job.id);
    calls[0].resolve(null);
    await new Promise(resolve => setTimeout(resolve, 0));

    await manager.resumeJob(job.id, 'mp4');
    expect(job.targetFormat).toBe('mp4');
    expect(job.outputName).toBe('resume-format.mp4');

    await vi.waitFor(() => expect(calls).toHaveLength(2));
    calls[1].resolve(new Blob(['mp4'], { type: 'video/mp4' }));
    await vi.waitFor(() => expect(job.status).toBe('completed'));
  });

  it('caches and revokes output download URLs', async () => {
    const originalCreate = Object.getOwnPropertyDescriptor(URL, 'createObjectURL');
    const originalRevoke = Object.getOwnPropertyDescriptor(URL, 'revokeObjectURL');
    const createObjectURL = vi.fn(() => 'blob:mock-url');
    const revokeObjectURL = vi.fn();
    Object.defineProperty(URL, 'createObjectURL', { value: createObjectURL, configurable: true });
    Object.defineProperty(URL, 'revokeObjectURL', { value: revokeObjectURL, configurable: true });
    try {
      const calls = createDeferredCalls();
      const info = makeFileInfo('download-1');
      const job = manager.createJob(info.file, info, 'webm');

      await vi.waitFor(() => expect(calls).toHaveLength(1));
      calls[0].resolve(new Blob(['out'], { type: 'video/webm' }));
      await vi.waitFor(() => expect(job.status).toBe('completed'));

      expect(job.getOutputFileName()).toBe('download-1.webm');
      expect(job.getDownloadUrl()).toBe('blob:mock-url');
      expect(job.getDownloadUrl()).toBe('blob:mock-url');
      expect(createObjectURL).toHaveBeenCalledTimes(1);

      await manager.removeJob(job.id);
      expect(revokeObjectURL).toHaveBeenCalledWith('blob:mock-url');
    } finally {
      if (originalCreate) {
        Object.defineProperty(URL, 'createObjectURL', originalCreate);
      }
      if (originalRevoke) {
        Object.defineProperty(URL, 'revokeObjectURL', originalRevoke);
      }
    }
  });

  it('marks a failed job and continues with the next queued job', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const calls = createDeferredCalls();
      const info1 = makeFileInfo('fail-1');
      const info2 = makeFileInfo('fail-2');
      const job1 = manager.createJob(info1.file, info1, 'webm');
      const job2 = manager.createJob(info2.file, info2, 'webm');

      await vi.waitFor(() => expect(calls).toHaveLength(1));

      calls[0].reject(new Error('decode failed'));
      await vi.waitFor(() => expect(job1.status).toBe('failed'));
      expect(job1.error).toBe('decode failed');

      await vi.waitFor(() => expect(job2.status).toBe('processing'));
      calls[1].resolve(new Blob(['two'], { type: 'video/webm' }));
      await vi.waitFor(() => expect(job2.status).toBe('completed'));
    } finally {
      errorSpy.mockRestore();
    }
  });

  it('removes a running job, aborts it, and advances the queue', async () => {
    const calls = createDeferredCalls();
    const info1 = makeFileInfo('remove-1');
    const info2 = makeFileInfo('remove-2');
    const job1 = manager.createJob(info1.file, info1, 'webm');
    const job2 = manager.createJob(info2.file, info2, 'webm');

    await vi.waitFor(() => expect(calls).toHaveLength(1));

    await manager.removeJob(job1.id);
    expect(manager.getJob(job1.id)).toBeUndefined();
    expect(calls[0].signal?.aborted).toBe(true);
    expect(mocks.deleteJobFromStorage).toHaveBeenCalledWith(job1.id);

    calls[0].resolve(new Blob(['removed'], { type: 'video/webm' }));
    await vi.waitFor(() => expect(job2.status).toBe('processing'));
    expect(job1.status).not.toBe('completed');

    calls[1].resolve(new Blob(['two'], { type: 'video/webm' }));
    await vi.waitFor(() => expect(job2.status).toBe('completed'));
  });

  it('fails a job when the output signature is invalid', async () => {
    const calls = createDeferredCalls();
    mocks.validateConversionSignature.mockResolvedValue({
      valid: false,
      error: 'Invalid output signature',
    });
    const info = makeFileInfo('sig-1');
    const job = manager.createJob(info.file, info, 'webm');

    await vi.waitFor(() => expect(calls).toHaveLength(1));

    calls[0].resolve(new Blob(['bad'], { type: 'video/webm' }));
    await vi.waitFor(() => expect(job.status).toBe('failed'));
    expect(job.error).toBe('Invalid output signature');
    expect(job.storedBlob).toBeUndefined();
  });

  it('clears all jobs and aborts the active conversion', async () => {
    const calls = createDeferredCalls();
    const info = makeFileInfo('clear-1');
    const job = manager.createJob(info.file, info, 'webm');

    await vi.waitFor(() => expect(calls).toHaveLength(1));

    await manager.clearAll();
    expect(manager.getAllJobs()).toHaveLength(0);
    expect(calls[0].signal?.aborted).toBe(true);

    calls[0].resolve(new Blob(['ignored'], { type: 'video/webm' }));
    await new Promise(resolve => setTimeout(resolve, 0));
    expect(job.status).not.toBe('completed');
  });
});
