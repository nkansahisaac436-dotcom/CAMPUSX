import { httpsCallable } from 'firebase/functions';
import { getDownloadURL, ref, uploadBytesResumable } from 'firebase/storage';
import { functions, storage } from '@/config/firebase';
import { MaterialType, SemesterNumber } from '@/types/models';
import { sanitizeFileName } from '@/utils/format';

export interface DuplicateCheckResult {
  isDuplicate: boolean;
  reason: string | null;
}

export interface PublishMaterialInput {
  courseId: string;
  type: MaterialType;
  title: string;
  fileUri: string;
  fileName: string;
  mimeType: string;
  fileSize: number;
  fileHash: string;
  year?: number;
  semester?: SemesterNumber;
  onProgress?: (progress: number) => void;
}

export async function checkDuplicateMaterialRemote(params: {
  courseId: string;
  fileHash: string;
  title: string;
  type: MaterialType;
}): Promise<DuplicateCheckResult> {
  const fn = httpsCallable<typeof params, DuplicateCheckResult>(
    functions,
    'checkDuplicateMaterial'
  );
  const res = await fn(params);
  return res.data;
}

export async function uploadAndPublishMaterial(
  input: PublishMaterialInput
): Promise<string> {
  const safeName = sanitizeFileName(input.fileName);
  const storagePath = `materials/${input.courseId}/${Date.now()}_${safeName}`;
  const storageRef = ref(storage, storagePath);

  const response = await fetch(input.fileUri);
  const blob = await response.blob();

  await new Promise<void>((resolve, reject) => {
    const task = uploadBytesResumable(storageRef, blob, {
      contentType: input.mimeType,
    });
    task.on(
      'state_changed',
      (snap) => {
        if (snap.totalBytes > 0 && input.onProgress) {
          input.onProgress(snap.bytesTransferred / snap.totalBytes);
        }
      },
      (err) => reject(err),
      async () => {
        try {
          await getDownloadURL(task.snapshot.ref);
          resolve();
        } catch (err) {
          reject(err);
        }
      }
    );
  });

  const publishFn = httpsCallable<
    {
      courseId: string;
      type: MaterialType;
      title: string;
      storagePath: string;
      fileName: string;
      mimeType: string;
      fileSize: number;
      fileHash: string;
      year?: number;
      semester?: SemesterNumber;
    },
    { id: string }
  >(functions, 'publishMaterial');

  const res = await publishFn({
    courseId: input.courseId,
    type: input.type,
    title: input.title.trim(),
    storagePath,
    fileName: input.fileName,
    mimeType: input.mimeType,
    fileSize: input.fileSize,
    fileHash: input.fileHash,
    year: input.year,
    semester: input.semester,
  });

  return res.data.id;
}

export async function setMaterialVisibility(
  materialId: string,
  status: 'published' | 'hidden' | 'removed'
): Promise<void> {
  const fn = httpsCallable<
    { materialId: string; status: 'published' | 'hidden' | 'removed' },
    { ok: boolean }
  >(functions, 'updateMaterialStatus');
  await fn({ materialId, status });
}
