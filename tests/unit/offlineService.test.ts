const memoryStore = new Map<string, string>();
const mockDiskFiles = new Map<string, number>();

jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: jest.fn(async (key: string) => memoryStore.get(key) ?? null),
    setItem: jest.fn(async (key: string, val: string) => {
      memoryStore.set(key, val);
    }),
    removeItem: jest.fn(async (key: string) => {
      memoryStore.delete(key);
    }),
  },
}));

jest.mock('react-native', () => ({
  Platform: { OS: 'android' },
  Linking: { openURL: jest.fn(async () => undefined) },
}));

jest.mock('expo-file-system/legacy', () => ({
  documentDirectory: 'file:///mock-docs/',
  cacheDirectory: 'file:///mock-cache/',
  getInfoAsync: jest.fn(async (uri: string) => {
    const size = mockDiskFiles.get(uri);
    return typeof size === 'number'
      ? { exists: true, size }
      : { exists: false };
  }),
  makeDirectoryAsync: jest.fn(async () => undefined),
  deleteAsync: jest.fn(async (uri: string) => {
    mockDiskFiles.delete(uri);
  }),
  getContentUriAsync: jest.fn(async (uri: string) => `content://${uri}`),
  createDownloadResumable: jest.fn((_url: string, targetUri: string) => ({
    savable: () => ({ url: _url, fileUri: targetUri }),
    downloadAsync: async () => {
      mockDiskFiles.set(targetUri, 4096);
      return { uri: targetUri, status: 200 };
    },
    resumeAsync: async () => {
      mockDiskFiles.set(targetUri, 4096);
      return { uri: targetUri, status: 200 };
    },
  })),
}));

jest.mock('expo-intent-launcher', () => ({
  startActivityAsync: jest.fn(async () => undefined),
}));

jest.mock('expo-sharing', () => ({
  isAvailableAsync: jest.fn(async () => true),
  shareAsync: jest.fn(async () => undefined),
}));

jest.mock('firebase/storage', () => ({
  ref: jest.fn((_storage, path: string) => ({ path })),
  getDownloadURL: jest.fn(async () => 'https://example.com/mock.pdf'),
}));

jest.mock('firebase/functions', () => ({
  httpsCallable: jest.fn(() => async () => ({ data: { ok: true } })),
}));

jest.mock('@/config/firebase', () => ({
  storage: {},
  functions: {},
}));

import * as IntentLauncher from 'expo-intent-launcher';
import {
  downloadMaterialForOffline,
  getLastStudied,
  getOfflineMaterial,
  getOfflineMaterialsList,
  getStructureCache,
  getTotalOfflineStorageBytes,
  mergeStructureCache,
  openOfflineFile,
  removeOfflineMaterial,
  resolveDownloadStatus,
  saveLastStudied,
} from '@/services/offlineService';
import { Material } from '@/types/models';

const sampleMaterial: Material = {
  id: 'mat-1',
  courseId: 'course-1',
  type: 'notes',
  title: 'Week 5 – Testing',
  storagePath: 'materials/course-1/week5.pdf',
  fileName: 'Week5_Testing.pdf',
  mimeType: 'application/pdf',
  fileSize: 4096,
  fileHash: 'abc123',
  uploadedBy: 'lec-1',
  status: 'published',
  downloadCount: 0,
};

describe('offlineService (airplane-mode readiness)', () => {
  beforeEach(() => {
    memoryStore.clear();
    mockDiskFiles.clear();
    jest.clearAllMocks();
  });

  test('downloads, caches locally, opens offline, and frees storage', async () => {
    expect(resolveDownloadStatus(sampleMaterial, null)).toEqual({
      state: 'not_downloaded',
      progress: 0,
    });

    const record = await downloadMaterialForOffline(sampleMaterial, {
      code: 'ITC 401',
      title: 'Software Engineering',
    });

    expect(record.localUri).toContain('mat-1_Week5_Testing.pdf');
    expect(await getTotalOfflineStorageBytes()).toBe(4096);

    const saved = await getOfflineMaterial('mat-1');
    expect(saved).not.toBeNull();
    expect(resolveDownloadStatus(sampleMaterial, saved)).toEqual({
      state: 'saved',
      progress: 1,
    });

    // Detects update available when remote fileHash changes
    const updatedMaterial = { ...sampleMaterial, fileHash: 'def456' };
    expect(resolveDownloadStatus(updatedMaterial, saved)).toEqual({
      state: 'update_available',
      progress: 0,
    });

    // Opens file completely from local URI
    await openOfflineFile(record.localUri, record.mimeType);
    expect(IntentLauncher.startActivityAsync).toHaveBeenCalledTimes(1);

    // Removes offline file and reclaims storage
    await removeOfflineMaterial('mat-1');
    expect(await getOfflineMaterialsList()).toHaveLength(0);
    expect(await getTotalOfflineStorageBytes()).toBe(0);
  });

  test('persists structure cache and last studied material offline', async () => {
    await mergeStructureCache({
      faculties: [{ id: 'f1', name: 'Science & Technology', active: true }],
    });
    const cache = await getStructureCache();
    expect(cache.faculties).toHaveLength(1);
    expect(cache.faculties[0].name).toBe('Science & Technology');

    await saveLastStudied({
      materialId: 'mat-1',
      courseId: 'course-1',
      courseCode: 'ITC 401',
      courseTitle: 'Software Engineering',
      materialTitle: 'Week 5 – Testing',
      type: 'notes',
      openedAt: '2026-11-27T12:00:00Z',
    });
    const last = await getLastStudied();
    expect(last?.courseCode).toBe('ITC 401');
  });
});
