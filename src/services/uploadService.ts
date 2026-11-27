import {
  addDoc,
  collection,
  doc,
  getDocs,
  query,
  serverTimestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';
import { getDownloadURL, ref, uploadBytesResumable } from 'firebase/storage';
import { auth, db, functions, storage } from '@/config/firebase';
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

function isFunctionUnavailable(err: unknown): boolean {
  const code = (err as { code?: string })?.code ?? '';
  return (
    code === 'functions/not-found' ||
    code === 'functions/unavailable' ||
    code === 'functions/internal'
  );
}

async function checkDuplicateLocalFirestore(params: {
  courseId: string;
  fileHash: string;
  title: string;
  type: MaterialType;
}): Promise<DuplicateCheckResult> {
  const normalizedTitle = params.title.trim().toLowerCase().replace(/\s+/g, ' ');
  const snap = await getDocs(
    query(collection(db, 'materials'), where('courseId', '==', params.courseId))
  );
  for (const d of snap.docs) {
    const data = d.data();
    if (data.status === 'removed') continue;
    if (params.fileHash && data.fileHash === params.fileHash) {
      return {
        isDuplicate: true,
        reason: `An identical file (${data.title}) is already uploaded for this course.`,
      };
    }
    if (
      normalizedTitle &&
      data.normalizedTitle === normalizedTitle &&
      data.type === params.type
    ) {
      return {
        isDuplicate: true,
        reason: `A ${params.type.replace('_', ' ')} titled "${data.title}" already exists in this course.`,
      };
    }
  }
  return { isDuplicate: false, reason: null };
}

export async function checkDuplicateMaterialRemote(params: {
  courseId: string;
  fileHash: string;
  title: string;
  type: MaterialType;
}): Promise<DuplicateCheckResult> {
  try {
    const fn = httpsCallable<typeof params, DuplicateCheckResult>(
      functions,
      'checkDuplicateMaterial'
    );
    const res = await fn(params);
    return res.data;
  } catch (err) {
    if (!isFunctionUnavailable(err)) throw err;
    return checkDuplicateLocalFirestore(params);
  }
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

  try {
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
  } catch (err) {
    if (!isFunctionUnavailable(err)) throw err;
    const dup = await checkDuplicateLocalFirestore({
      courseId: input.courseId,
      fileHash: input.fileHash,
      title: input.title,
      type: input.type,
    });
    if (dup.isDuplicate) {
      throw new Error(dup.reason ?? 'Duplicate material detected.');
    }
    const uid = auth.currentUser?.uid ?? '';
    const now = serverTimestamp();
    const docBody: Record<string, unknown> = {
      courseId: input.courseId,
      type: input.type,
      title: input.title.trim(),
      normalizedTitle: input.title.trim().toLowerCase().replace(/\s+/g, ' '),
      storagePath,
      fileName: input.fileName,
      mimeType: input.mimeType,
      fileSize: Math.round(input.fileSize),
      fileHash: input.fileHash,
      uploadedBy: uid,
      uploadedByName: auth.currentUser?.displayName ?? '',
      status: 'published',
      verified: true,
      downloadCount: 0,
      createdAt: now,
      updatedAt: now,
    };
    if (input.year) docBody.year = input.year;
    if (input.semester) docBody.semester = input.semester;
    const refDoc = await addDoc(collection(db, 'materials'), docBody);
    return refDoc.id;
  }
}

export async function setMaterialVisibility(
  materialId: string,
  status: 'published' | 'hidden' | 'removed'
): Promise<void> {
  try {
    const fn = httpsCallable<
      { materialId: string; status: 'published' | 'hidden' | 'removed' },
      { ok: boolean }
    >(functions, 'updateMaterialStatus');
    await fn({ materialId, status });
  } catch (err) {
    if (!isFunctionUnavailable(err)) throw err;
    await updateDoc(doc(db, 'materials', materialId), {
      status,
      updatedAt: serverTimestamp(),
    });
  }
}
