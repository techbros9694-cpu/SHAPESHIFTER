/**
 * IndexedDB storage service for SHAPESHIFTER recovery points and file persistence
 */

import { FileCategory } from '../types';

export interface PersistentJobData {
  id: string;
  fileName: string;
  fileSize: number;
  fileType: string;
  category: FileCategory;
  targetFormat: string;
  status: 'queued' | 'processing' | 'paused' | 'completed' | 'failed' | 'canceled' | 'recoverable';
  progress: number;
  error?: string;
  fileBlob: Blob;
  outputBlob?: Blob;
  outputName?: string;
  createdAt: number;
  completedAt?: number;
}

const DB_NAME = 'shapeshifter_db';
const STORE_NAME = 'jobs';
const DB_VERSION = 1;

export function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onerror = () => {
      reject(request.error || new Error('Failed to open IndexedDB'));
    };

    request.onsuccess = () => {
      resolve(request.result);
    };

    request.onupgradeneeded = event => {
      const db = (event.target as IDBOpenDBRequest).result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
  });
}

export async function saveJobToStorage(job: PersistentJobData): Promise<void> {
  try {
    const db = await openDatabase();
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction(STORE_NAME, 'readwrite');
      const store = transaction.objectStore(STORE_NAME);
      const request = store.put(job);

      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error || new Error('Failed to save job'));
    });
  } catch (err) {
    console.error('Storage save error:', err);
  }
}

export async function getJobsFromStorage(): Promise<PersistentJobData[]> {
  try {
    const db = await openDatabase();
    return await new Promise<PersistentJobData[]>((resolve, reject) => {
      const transaction = db.transaction(STORE_NAME, 'readonly');
      const store = transaction.objectStore(STORE_NAME);
      const request = store.getAll();

      request.onsuccess = () => resolve(request.result || []);
      request.onerror = () => reject(request.error || new Error('Failed to retrieve jobs'));
    });
  } catch (err) {
    console.error('Storage retrieve error:', err);
    return [];
  }
}

export async function deleteJobFromStorage(id: string): Promise<void> {
  try {
    const db = await openDatabase();
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction(STORE_NAME, 'readwrite');
      const store = transaction.objectStore(STORE_NAME);
      const request = store.delete(id);

      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error || new Error('Failed to delete job'));
    });
  } catch (err) {
    console.error('Storage delete error:', err);
  }
}

export async function clearAllStorage(): Promise<void> {
  try {
    const db = await openDatabase();
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction(STORE_NAME, 'readwrite');
      const store = transaction.objectStore(STORE_NAME);
      const request = store.clear();

      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error || new Error('Failed to clear storage'));
    });
  } catch (err) {
    console.error('Storage clear error:', err);
  }
}
