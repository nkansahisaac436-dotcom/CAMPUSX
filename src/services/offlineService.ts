import AsyncStorage from '@react-native-async-storage/async-storage';
import * as FileSystem from 'expo-file-system/legacy';
import * as IntentLauncher from 'expo-intent-launcher';
import * as Sharing from 'expo-sharing';
import { httpsCallable } from 'firebase/functions';
import { getDownloadURL, ref } from 'firebase/storage';
import { Linking, Platform } from 'react-native';
import { functions, storage } from '@/config/firebase';
import {
  Course,
  Department,
  Faculty,
  Material,
  MaterialType,
  Programme,
} from '@/types/models';
import { sanitizeFileName } from '@/utils/format';

const OFFLINE_MATERIALS_KEY = '@campussphere/offline_materials_v1';
const STRUCTURE_CACHE_KEY = '@campussphere/structure_cache_v1';
const LAST_STUDIED_KEY = '@campussphere/last_studied_v1';
const RESUME_DATA_PREFIX = '@campussphere/resume_';

export type OfflineDownloadState =
  | 'not_downloaded'
  | 'downloading'
  | 'saved'
  | 'update_available';

export interface OfflineMaterialRecord {
  materialId: string;
  courseId: string;
  courseCode: string;
  courseTitle: string;
  title: string;
  type: MaterialType;
  fileName: string;
  mimeType: string;
  fileSize: number;
  fileHash: string;
  localUri: string;
  downloadedAt: string;
}

export interface StructureCache {
  faculties: Faculty[];
  departments: Department[];
  programmes: Programme[];
  courses: Course[];
  materialsByCourse: Record<string, Material[]>;
  syncedAt: string;
}

export interface LastStudiedRecord {
  materialId: string;
  courseId: string;
  courseCode: string;
  courseTitle: string;
  materialTitle: string;
  type: MaterialType;
  openedAt: string;
}

function getOfflineDir(): string {
  const base = FileSystem.documentDirectory ?? FileSystem.cacheDirectory ?? '';
  return `${base}campussphere_materials/`;
}

async function ensureOfflineDir(): Promise<string> {
  const dir = getOfflineDir();
  if (Platform.OS === 'web' || !dir) return dir;
  const info = await FileSystem.getInfoAsync(dir);
  if (!info.exists) {
    await FileSystem.makeDirectoryAsync(dir, { intermediates: true });
  }
  return dir;
}

export async function getOfflineMaterialsMap(): Promise<
  Record<string, OfflineMaterialRecord>
> {
  try {
    const raw = await AsyncStorage.getItem(OFFLINE_MATERIALS_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as Record<string, OfflineMaterialRecord>;
  } catch {
    return {};
  }
}

export async function getOfflineMaterialsList(): Promise<OfflineMaterialRecord[]> {
  const map = await getOfflineMaterialsMap();
  return Object.values(map).sort(
    (a, b) => new Date(b.downloadedAt).getTime() - new Date(a.downloadedAt).getTime()
  );
}

export async function getOfflineMaterial(
  materialId: string
): Promise<OfflineMaterialRecord | null> {
  const map = await getOfflineMaterialsMap();
  const record = map[materialId];
  if (!record) return null;

  if (Platform.OS !== 'web') {
    const info = await FileSystem.getInfoAsync(record.localUri);
    if (!info.exists) {
      delete map[materialId];
      await AsyncStorage.setItem(OFFLINE_MATERIALS_KEY, JSON.stringify(map));
      return null;
    }
  }
  return record;
}

export function resolveDownloadStatus(
  material: Material,
  offlineRecord: OfflineMaterialRecord | null | undefined,
  activeProgress?: number
): { state: OfflineDownloadState; progress: number } {
  if (typeof activeProgress === 'number') {
    return { state: 'downloading', progress: activeProgress };
  }
  if (!offlineRecord) {
    return { state: 'not_downloaded', progress: 0 };
  }
  if (offlineRecord.fileHash !== material.fileHash) {
    return { state: 'update_available', progress: 0 };
  }
  return { state: 'saved', progress: 1 };
}

export async function downloadMaterialForOffline(
  material: Material,
  courseMeta: { code: string; title: string },
  onProgress?: (progress: number) => void
): Promise<OfflineMaterialRecord> {
  if (Platform.OS === 'web') {
    const url = await getDownloadURL(ref(storage, material.storagePath));
    await Linking.openURL(url);
    const record: OfflineMaterialRecord = {
      materialId: material.id,
      courseId: material.courseId,
      courseCode: courseMeta.code,
      courseTitle: courseMeta.title,
      title: material.title,
      type: material.type,
      fileName: material.fileName,
      mimeType: material.mimeType,
      fileSize: material.fileSize,
      fileHash: material.fileHash,
      localUri: url,
      downloadedAt: new Date().toISOString(),
    };
    const map = await getOfflineMaterialsMap();
    map[material.id] = record;
    await AsyncStorage.setItem(OFFLINE_MATERIALS_KEY, JSON.stringify(map));
    return record;
  }

  const dir = await ensureOfflineDir();
  const safeName = sanitizeFileName(material.fileName || `${material.id}.pdf`);
  const targetUri = `${dir}${material.id}_${safeName}`;
  const resumeKey = `${RESUME_DATA_PREFIX}${material.id}`;

  const downloadUrl = await getDownloadURL(ref(storage, material.storagePath));
  const savedResume = await AsyncStorage.getItem(resumeKey);

  const callback = (dp: FileSystem.DownloadProgressData) => {
    if (dp.totalBytesExpectedToWrite > 0 && onProgress) {
      onProgress(dp.totalBytesWritten / dp.totalBytesExpectedToWrite);
    }
  };

  let resumable: FileSystem.DownloadResumable;
  if (savedResume) {
    try {
      const parsed = JSON.parse(savedResume) as {
        url: string;
        fileUri: string;
        options?: FileSystem.DownloadOptions;
        resumeData?: string;
      };
      resumable = new FileSystem.DownloadResumable(
        downloadUrl,
        targetUri,
        parsed.options ?? {},
        callback,
        parsed.resumeData
      );
    } catch {
      resumable = FileSystem.createDownloadResumable(downloadUrl, targetUri, {}, callback);
    }
  } else {
    resumable = FileSystem.createDownloadResumable(downloadUrl, targetUri, {}, callback);
  }

  let result: FileSystem.FileSystemDownloadResult | undefined;
  try {
    result = savedResume
      ? await resumable.resumeAsync()
      : await resumable.downloadAsync();
  } catch (err) {
    // Persist partial download state so weak connections can retry/resume
    try {
      const savable = resumable.savable();
      await AsyncStorage.setItem(resumeKey, JSON.stringify(savable));
    } catch {
      // Ignore resume snapshot errors
    }
    throw err;
  }

  if (!result || !result.uri) {
    throw new Error('Download did not complete. Check your connection and retry.');
  }

  await AsyncStorage.removeItem(resumeKey);
  const info = await FileSystem.getInfoAsync(result.uri);
  const actualSize =
    info.exists && typeof info.size === 'number' && info.size > 0
      ? info.size
      : material.fileSize;

  const record: OfflineMaterialRecord = {
    materialId: material.id,
    courseId: material.courseId,
    courseCode: courseMeta.code,
    courseTitle: courseMeta.title,
    title: material.title,
    type: material.type,
    fileName: material.fileName,
    mimeType: material.mimeType,
    fileSize: actualSize,
    fileHash: material.fileHash,
    localUri: result.uri,
    downloadedAt: new Date().toISOString(),
  };

  const map = await getOfflineMaterialsMap();
  map[material.id] = record;
  await AsyncStorage.setItem(OFFLINE_MATERIALS_KEY, JSON.stringify(map));

  // Best-effort server analytics logging
  try {
    const recordFn = httpsCallable<{ materialId: string }, { ok: boolean }>(
      functions,
      'recordMaterialDownload'
    );
    await recordFn({ materialId: material.id });
  } catch {
    // Do not fail offline save if analytics call fails transiently
  }

  onProgress?.(1);
  return record;
}

export async function openOfflineFile(
  localUri: string,
  mimeType: string
): Promise<void> {
  if (Platform.OS === 'web') {
    await Linking.openURL(localUri);
    return;
  }

  const info = await FileSystem.getInfoAsync(localUri);
  if (!info.exists) {
    throw new Error('Saved file could not be found on this device. Download it again.');
  }

  if (Platform.OS === 'android') {
    try {
      const contentUri = await FileSystem.getContentUriAsync(localUri);
      await IntentLauncher.startActivityAsync('android.intent.action.VIEW', {
        data: contentUri,
        flags: 1, // FLAG_GRANT_READ_URI_PERMISSION
        type: mimeType || 'application/pdf',
      });
      return;
    } catch {
      // Fall back to Sharing if no default viewer handled the Intent
    }
  }

  const canShare = await Sharing.isAvailableAsync();
  if (!canShare) {
    throw new Error('No document viewer is available on this device.');
  }
  await Sharing.shareAsync(localUri, {
    mimeType: mimeType || 'application/pdf',
    dialogTitle: 'Open offline material',
  });
}

export async function removeOfflineMaterial(materialId: string): Promise<void> {
  const map = await getOfflineMaterialsMap();
  const existing = map[materialId];
  if (existing && Platform.OS !== 'web') {
    try {
      await FileSystem.deleteAsync(existing.localUri, { idempotent: true });
    } catch {
      // Ignore missing file errors
    }
  }
  delete map[materialId];
  await AsyncStorage.setItem(OFFLINE_MATERIALS_KEY, JSON.stringify(map));
  await AsyncStorage.removeItem(`${RESUME_DATA_PREFIX}${materialId}`);
}

export async function getTotalOfflineStorageBytes(): Promise<number> {
  const list = await getOfflineMaterialsList();
  return list.reduce((sum, item) => sum + (item.fileSize || 0), 0);
}

export async function getStructureCache(): Promise<StructureCache> {
  try {
    const raw = await AsyncStorage.getItem(STRUCTURE_CACHE_KEY);
    if (raw) {
      return JSON.parse(raw) as StructureCache;
    }
  } catch {
    // Fallback below
  }
  return {
    faculties: [],
    departments: [],
    programmes: [],
    courses: [],
    materialsByCourse: {},
    syncedAt: '',
  };
}

export async function mergeStructureCache(
  partial: Partial<StructureCache>
): Promise<void> {
  const current = await getStructureCache();
  const next: StructureCache = {
    faculties: partial.faculties ?? current.faculties,
    departments: partial.departments ?? current.departments,
    programmes: partial.programmes ?? current.programmes,
    courses: partial.courses ?? current.courses,
    materialsByCourse: {
      ...current.materialsByCourse,
      ...(partial.materialsByCourse ?? {}),
    },
    syncedAt: new Date().toISOString(),
  };
  await AsyncStorage.setItem(STRUCTURE_CACHE_KEY, JSON.stringify(next));
}

export async function saveLastStudied(record: LastStudiedRecord): Promise<void> {
  await AsyncStorage.setItem(LAST_STUDIED_KEY, JSON.stringify(record));
}

export async function getLastStudied(): Promise<LastStudiedRecord | null> {
  try {
    const raw = await AsyncStorage.getItem(LAST_STUDIED_KEY);
    return raw ? (JSON.parse(raw) as LastStudiedRecord) : null;
  } catch {
    return null;
  }
}
