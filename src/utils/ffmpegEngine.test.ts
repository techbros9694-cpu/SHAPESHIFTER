/**
 * Tests for the FFmpeg engine: load configuration, progress tracking,
 * cancellation and completion flow.
 *
 * These tests mock @ffmpeg/ffmpeg and do NOT execute real FFmpeg.wasm.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  FFmpegSupportedFormats,
  FFMPEG_LOAD_CONFIG,
  buildFFmpegArgs,
  processWithFFmpeg,
} from '../utils/ffmpegEngine';

type ProgressListener = (event: { progress: number }) => void;

function makeFile(bytes = new Uint8Array([1, 2, 3])): File {
  return {
    name: 'clip.mp4',
    arrayBuffer: () => {
      const buffer = new ArrayBuffer(bytes.length);
      new Uint8Array(buffer).set(bytes);
      return Promise.resolve(buffer);
    },
  } as unknown as File;
}

const mocks = vi.hoisted(() => ({
  load: vi.fn(),
  exec: vi.fn(),
  writeFile: vi.fn(),
  readFile: vi.fn(),
  terminate: vi.fn(),
  on: vi.fn(),
  off: vi.fn(),
  progressListener: null as ProgressListener | null,
}));

vi.mock('@ffmpeg/ffmpeg', () => {
  return {
    FFmpeg: class FFmpegMock {
      load = mocks.load;
      exec = mocks.exec;
      writeFile = mocks.writeFile;
      readFile = mocks.readFile;
      terminate = mocks.terminate;
      on = mocks.on;
      off = mocks.off;
    },
  };
});

describe('FFmpeg load configuration', () => {
  it('uses local same-origin asset URLs for core, wasm and worker', () => {
    expect(FFMPEG_LOAD_CONFIG.coreURL).toBe('/ffmpeg/ffmpeg-core.js');
    expect(FFMPEG_LOAD_CONFIG.wasmURL).toBe('/ffmpeg/ffmpeg-core.wasm');
    expect(FFMPEG_LOAD_CONFIG.classWorkerURL).toBe('/ffmpeg/worker.js');
    for (const url of Object.values(FFMPEG_LOAD_CONFIG)) {
      expect(url).not.toMatch(/^https?:\/\//);
    }
  });
});

describe('processWithFFmpeg', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.progressListener = null;
    mocks.load.mockResolvedValue(true);
    mocks.writeFile.mockResolvedValue(true);
    mocks.exec.mockImplementation(() => {
      mocks.progressListener?.({ progress: 0.5 });
      mocks.progressListener?.({ progress: 1 });
      return Promise.resolve();
    });
    mocks.readFile.mockResolvedValue(new Uint8Array([0x1a, 0x45, 0xdf, 0xa3]));
    mocks.on.mockImplementation((event: string, cb: ProgressListener) => {
      if (event === 'progress') mocks.progressListener = cb;
    });
    mocks.off.mockImplementation(() => {
      mocks.progressListener = null;
    });
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('loads the local core and reports progress capped at 99% until the output is read', async () => {
    const progress: number[] = [];

    const blob = await processWithFFmpeg(makeFile(), 'webm', 'video', undefined, p =>
      progress.push(p)
    );

    expect(mocks.load).toHaveBeenCalledWith(FFMPEG_LOAD_CONFIG);
    expect(blob).toBeInstanceOf(Blob);
    expect(blob?.type).toBe('video/webm');
    expect(progress).toEqual([50, 99, 100]);
    expect(mocks.terminate).toHaveBeenCalled();
  });

  it('throws a meaningful error when FFmpeg fails to load', async () => {
    mocks.load.mockRejectedValue(new Error('404 ffmpeg-core.js'));

    await expect(processWithFFmpeg(makeFile(), 'webm', 'video')).rejects.toThrow(
      'Failed to load FFmpeg engine: 404 ffmpeg-core.js'
    );
    expect(mocks.terminate).toHaveBeenCalled();
  });

  it('returns null and notifies cancellation when the signal is already aborted', async () => {
    const controller = new AbortController();
    controller.abort();
    const onCanceled = vi.fn();

    const result = await processWithFFmpeg(
      makeFile(),
      'webm',
      'video',
      onCanceled,
      undefined,
      controller.signal
    );

    expect(result).toBeNull();
    expect(onCanceled).toHaveBeenCalledTimes(1);
    expect(mocks.load).not.toHaveBeenCalled();
  });

  it('throws the conversion error when exec fails', async () => {
    mocks.exec.mockRejectedValue(new Error('Conversion failed'));

    await expect(processWithFFmpeg(makeFile(), 'webm', 'video')).rejects.toThrow(
      'Conversion failed'
    );
    expect(mocks.terminate).toHaveBeenCalled();
  });
});

describe('FFmpegSupportedFormats', () => {
  it('has all required video formats', () => {
    const videoIds = Object.keys(FFmpegSupportedFormats.video);
    expect(videoIds).toContain('mp4');
    expect(videoIds).toContain('webm');
    expect(videoIds).toContain('mov');
    expect(videoIds).toContain('mkv');
    expect(videoIds).toContain('avi');
    expect(videoIds).toHaveLength(5);
  });

  it('has all required audio formats', () => {
    const audioIds = Object.keys(FFmpegSupportedFormats.audio);
    expect(audioIds).toContain('mp3');
    expect(audioIds).toContain('wav');
    expect(audioIds).toContain('aac');
    expect(audioIds).toContain('ogg');
    expect(audioIds).toContain('flac');
    expect(audioIds).toHaveLength(5);
  });
});

describe('buildFFmpegArgs', () => {
  it('builds correct args for MP4 video', () => {
    const args = buildFFmpegArgs('mp4', 'input.mp4', 'video' as const);
    expect(args).toEqual(['-i', 'input.mp4', '-c:v', 'libx264', '-c:a', 'aac', '-y', 'output.mp4']);
  });

  it('builds correct args for WebM video', () => {
    const args = buildFFmpegArgs('webm', 'input.webm', 'video' as const);
    expect(args).toEqual([
      '-i',
      'input.webm',
      '-c:v',
      'libvpx',
      '-c:a',
      'libvorbis',
      '-y',
      'output.webm',
    ]);
  });

  it('builds correct args for audio MP3', () => {
    const args = buildFFmpegArgs('mp3', 'input.mp3', 'audio' as const);
    expect(args).toEqual(['-i', 'input.mp3', '-vn', '-c:a', 'libmp3lame', '-y', 'output.mp3']);
  });
});
