import * as admin from 'firebase-admin';
import { FieldValue } from 'firebase-admin/firestore';
import { CallableRequest, HttpsError, onCall } from 'firebase-functions/v2/https';

const ALLOWED_TYPES = new Set([
  'notes',
  'outline',
  'assignment',
  'past_question',
  'marking_guide',
]);

const ALLOWED_MIMES = new Set([
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
]);

const MAX_FILE_BYTES = 52428800; // 50 MB

function normalizeTitle(title: string): string {
  return title.trim().toLowerCase().replace(/\s+/g, ' ');
}

function assertActiveStaffOrAdmin(request: CallableRequest): { uid: string; role: string } {
  if (!request.auth) {
    throw new HttpsError('unauthenticated', 'Authentication is required.');
  }
  const role = String(request.auth.token.role ?? '');
  const status = String(request.auth.token.status ?? '');
  if (status !== 'active' || (role !== 'lecturer' && role !== 'admin')) {
    throw new HttpsError('permission-denied', 'Only active lecturers or admins can manage materials.');
  }
  return { uid: request.auth.uid, role };
}

async function findMaterialDuplicate(
  courseId: string,
  fileHash: string,
  title: string,
  type: string
): Promise<string | null> {
  const db = admin.firestore();
  const normalizedTitle = normalizeTitle(title);

  if (fileHash) {
    const hashSnap = await db
      .collection('materials')
      .where('courseId', '==', courseId)
      .where('fileHash', '==', fileHash)
      .get();

    const activeHashMatch = hashSnap.docs.find((d) => d.data().status !== 'removed');
    if (activeHashMatch) {
      return `An identical file (${activeHashMatch.data().title}) is already uploaded for this course.`;
    }
  }

  if (normalizedTitle && type) {
    const titleSnap = await db
      .collection('materials')
      .where('courseId', '==', courseId)
      .where('normalizedTitle', '==', normalizedTitle)
      .where('type', '==', type)
      .get();

    const activeTitleMatch = titleSnap.docs.find((d) => d.data().status !== 'removed');
    if (activeTitleMatch) {
      return `A ${type.replace('_', ' ')} titled "${activeTitleMatch.data().title}" already exists in this course.`;
    }
  }

  return null;
}

export const checkDuplicateMaterial = onCall(async (request) => {
  assertActiveStaffOrAdmin(request);

  const courseId = String(request.data?.courseId ?? '').trim();
  const fileHash = String(request.data?.fileHash ?? '').trim().toLowerCase();
  const title = String(request.data?.title ?? '').trim();
  const type = String(request.data?.type ?? '').trim();

  if (!courseId) {
    throw new HttpsError('invalid-argument', 'courseId is required.');
  }

  const reason = await findMaterialDuplicate(courseId, fileHash, title, type);
  return {
    isDuplicate: Boolean(reason),
    reason: reason ?? null,
  };
});

export const publishMaterial = onCall(async (request) => {
  const { uid, role } = assertActiveStaffOrAdmin(request);
  const data = request.data ?? {};

  const courseId = String(data.courseId ?? '').trim();
  const type = String(data.type ?? '').trim();
  const title = String(data.title ?? '').trim();
  const storagePath = String(data.storagePath ?? '').trim();
  const fileName = String(data.fileName ?? '').trim();
  const mimeType = String(data.mimeType ?? '').trim();
  const fileSize = Number(data.fileSize ?? 0);
  const fileHash = String(data.fileHash ?? '').trim().toLowerCase();

  if (
    !courseId ||
    !ALLOWED_TYPES.has(type) ||
    !title ||
    !storagePath.startsWith(`materials/${courseId}/`) ||
    !fileName ||
    !ALLOWED_MIMES.has(mimeType) ||
    !Number.isFinite(fileSize) ||
    fileSize <= 0 ||
    fileSize > MAX_FILE_BYTES ||
    !fileHash
  ) {
    throw new HttpsError('invalid-argument', 'Invalid material metadata or unsupported file type/size.');
  }

  const db = admin.firestore();
  const courseSnap = await db.collection('courses').doc(courseId).get();
  if (!courseSnap.exists) {
    throw new HttpsError('not-found', 'Course not found.');
  }
  const courseData = courseSnap.data()!;
  const lecturerIds: string[] = Array.isArray(courseData.lecturerIds)
    ? courseData.lecturerIds
    : [];

  if (role !== 'admin' && !lecturerIds.includes(uid)) {
    throw new HttpsError(
      'permission-denied',
      'You are not assigned to upload materials for this course.'
    );
  }

  const isVaultType = type === 'past_question' || type === 'marking_guide';
  const year = data.year !== undefined ? Number(data.year) : undefined;
  const semester = data.semester !== undefined ? Number(data.semester) : undefined;
  if (isVaultType && (!year || year < 1990 || year > 2100 || ![1, 2].includes(semester ?? 0))) {
    throw new HttpsError(
      'invalid-argument',
      'Past questions and marking guides require a valid year and semester (1 or 2).'
    );
  }

  const dupReason = await findMaterialDuplicate(courseId, fileHash, title, type);
  if (dupReason) {
    throw new HttpsError('already-exists', dupReason);
  }

  const uploaderSnap = await db.collection('users').doc(uid).get();
  const uploadedByName = uploaderSnap.exists
    ? String(uploaderSnap.data()?.fullName ?? '')
    : '';

  const now = FieldValue.serverTimestamp();
  const materialDoc: Record<string, unknown> = {
    courseId,
    type,
    title,
    normalizedTitle: normalizeTitle(title),
    storagePath,
    fileName,
    mimeType,
    fileSize: Math.round(fileSize),
    fileHash,
    uploadedBy: uid,
    uploadedByName,
    status: 'published',
    verified: true,
    downloadCount: 0,
    createdAt: now,
    updatedAt: now,
  };

  if (isVaultType) {
    materialDoc.year = year;
    materialDoc.semester = semester;
  }

  const ref = await db.collection('materials').add(materialDoc);
  return { id: ref.id };
});

export const updateMaterialStatus = onCall(async (request) => {
  const { uid, role } = assertActiveStaffOrAdmin(request);
  const materialId = String(request.data?.materialId ?? '').trim();
  const nextStatus = String(request.data?.status ?? '').trim();

  if (!materialId || !['published', 'hidden', 'removed'].includes(nextStatus)) {
    throw new HttpsError('invalid-argument', 'Valid materialId and status are required.');
  }

  const db = admin.firestore();
  const matRef = db.collection('materials').doc(materialId);
  const matSnap = await matRef.get();
  if (!matSnap.exists) {
    throw new HttpsError('not-found', 'Material not found.');
  }
  const matData = matSnap.data()!;

  if (role !== 'admin' && matData.uploadedBy !== uid) {
    throw new HttpsError('permission-denied', 'You can only manage your own uploads.');
  }

  await matRef.update({
    status: nextStatus,
    updatedAt: FieldValue.serverTimestamp(),
  });

  if (role === 'admin' && nextStatus === 'removed') {
    await db.collection('adminLogs').add({
      actorUid: uid,
      action: 'remove_material',
      targetId: materialId,
      details: `Removed material: ${matData.title}`,
      createdAt: FieldValue.serverTimestamp(),
    });
  }

  return { ok: true };
});
