import * as admin from 'firebase-admin';
import { FieldValue } from 'firebase-admin/firestore';
import { CallableRequest, HttpsError, onCall } from 'firebase-functions/v2/https';

function assertActiveAdmin(request: CallableRequest): string {
  if (!request.auth) {
    throw new HttpsError('unauthenticated', 'Authentication is required.');
  }
  if (
    request.auth.token.role !== 'admin' ||
    request.auth.token.status !== 'active'
  ) {
    throw new HttpsError('permission-denied', 'Only active admins can manage academic structure.');
  }
  return request.auth.uid;
}

function normalizeCourseCode(code: string): string {
  return code.trim().toUpperCase().replace(/[\s-]+/g, '');
}

async function logAdminAction(
  actorUid: string,
  action: string,
  targetId: string,
  details: string
) {
  await admin.firestore().collection('adminLogs').add({
    actorUid,
    action,
    targetId,
    details,
    createdAt: FieldValue.serverTimestamp(),
  });
}

export const upsertFaculty = onCall(async (request) => {
  const actorUid = assertActiveAdmin(request);
  const id = typeof request.data?.id === 'string' ? request.data.id.trim() : '';
  const name = String(request.data?.name ?? '').trim();
  const active = request.data?.active !== false;

  if (!name) {
    throw new HttpsError('invalid-argument', 'Faculty name is required.');
  }

  const db = admin.firestore();
  const dupSnap = await db
    .collection('faculties')
    .where('nameLower', '==', name.toLowerCase())
    .limit(1)
    .get();

  if (!dupSnap.empty && dupSnap.docs[0].id !== id) {
    throw new HttpsError('already-exists', `Faculty "${name}" already exists.`);
  }

  const now = FieldValue.serverTimestamp();
  if (id) {
    await db.collection('faculties').doc(id).update({
      name,
      nameLower: name.toLowerCase(),
      active,
      updatedAt: now,
    });
    await logAdminAction(actorUid, 'update_structure', id, `Updated faculty: ${name}`);
    return { id };
  }

  const ref = await db.collection('faculties').add({
    name,
    nameLower: name.toLowerCase(),
    active,
    createdAt: now,
    updatedAt: now,
  });
  await logAdminAction(actorUid, 'create_structure', ref.id, `Created faculty: ${name}`);
  return { id: ref.id };
});

export const upsertDepartment = onCall(async (request) => {
  const actorUid = assertActiveAdmin(request);
  const id = typeof request.data?.id === 'string' ? request.data.id.trim() : '';
  const facultyId = String(request.data?.facultyId ?? '').trim();
  const name = String(request.data?.name ?? '').trim();
  const active = request.data?.active !== false;

  if (!facultyId || !name) {
    throw new HttpsError('invalid-argument', 'Faculty and department name are required.');
  }

  const db = admin.firestore();
  const dupSnap = await db
    .collection('departments')
    .where('facultyId', '==', facultyId)
    .where('nameLower', '==', name.toLowerCase())
    .limit(1)
    .get();

  if (!dupSnap.empty && dupSnap.docs[0].id !== id) {
    throw new HttpsError('already-exists', `Department "${name}" already exists in this faculty.`);
  }

  const now = FieldValue.serverTimestamp();
  if (id) {
    await db.collection('departments').doc(id).update({
      facultyId,
      name,
      nameLower: name.toLowerCase(),
      active,
      updatedAt: now,
    });
    await logAdminAction(actorUid, 'update_structure', id, `Updated department: ${name}`);
    return { id };
  }

  const ref = await db.collection('departments').add({
    facultyId,
    name,
    nameLower: name.toLowerCase(),
    active,
    createdAt: now,
    updatedAt: now,
  });
  await logAdminAction(actorUid, 'create_structure', ref.id, `Created department: ${name}`);
  return { id: ref.id };
});

export const upsertProgramme = onCall(async (request) => {
  const actorUid = assertActiveAdmin(request);
  const id = typeof request.data?.id === 'string' ? request.data.id.trim() : '';
  const facultyId = String(request.data?.facultyId ?? '').trim();
  const departmentId = String(request.data?.departmentId ?? '').trim();
  const name = String(request.data?.name ?? '').trim();
  const durationLevels = Number(request.data?.durationLevels ?? 4);
  const active = request.data?.active !== false;

  if (!facultyId || !departmentId || !name) {
    throw new HttpsError('invalid-argument', 'Faculty, department, and programme name are required.');
  }

  const db = admin.firestore();
  const dupSnap = await db
    .collection('programmes')
    .where('departmentId', '==', departmentId)
    .where('nameLower', '==', name.toLowerCase())
    .limit(1)
    .get();

  if (!dupSnap.empty && dupSnap.docs[0].id !== id) {
    throw new HttpsError('already-exists', `Programme "${name}" already exists in this department.`);
  }

  const now = FieldValue.serverTimestamp();
  if (id) {
    await db.collection('programmes').doc(id).update({
      facultyId,
      departmentId,
      name,
      nameLower: name.toLowerCase(),
      durationLevels: [1, 2, 3, 4].includes(durationLevels) ? durationLevels : 4,
      active,
      updatedAt: now,
    });
    await logAdminAction(actorUid, 'update_structure', id, `Updated programme: ${name}`);
    return { id };
  }

  const ref = await db.collection('programmes').add({
    facultyId,
    departmentId,
    name,
    nameLower: name.toLowerCase(),
    durationLevels: [1, 2, 3, 4].includes(durationLevels) ? durationLevels : 4,
    active,
    createdAt: now,
    updatedAt: now,
  });
  await logAdminAction(actorUid, 'create_structure', ref.id, `Created programme: ${name}`);
  return { id: ref.id };
});

export const upsertCourse = onCall(async (request) => {
  const actorUid = assertActiveAdmin(request);
  const id = typeof request.data?.id === 'string' ? request.data.id.trim() : '';
  const facultyId = String(request.data?.facultyId ?? '').trim();
  const departmentId = String(request.data?.departmentId ?? '').trim();
  const programmeId = String(request.data?.programmeId ?? '').trim();
  const rawCode = String(request.data?.code ?? '').trim().toUpperCase();
  const title = String(request.data?.title ?? '').trim();
  const level = Number(request.data?.level);
  const semester = Number(request.data?.semester);
  const lecturerIds = Array.isArray(request.data?.lecturerIds)
    ? request.data.lecturerIds.map((x: unknown) => String(x)).filter(Boolean)
    : [];
  const active = request.data?.active !== false;

  const normalizedCode = normalizeCourseCode(rawCode);
  if (
    !facultyId ||
    !departmentId ||
    !programmeId ||
    !normalizedCode ||
    !title ||
    ![100, 200, 300, 400].includes(level) ||
    ![1, 2].includes(semester)
  ) {
    throw new HttpsError(
      'invalid-argument',
      'Valid programme, course code, title, level (100-400), and semester (1-2) are required.'
    );
  }

  const db = admin.firestore();
  const dupSnap = await db
    .collection('courses')
    .where('programmeId', '==', programmeId)
    .where('normalizedCode', '==', normalizedCode)
    .limit(1)
    .get();

  if (!dupSnap.empty && dupSnap.docs[0].id !== id) {
    throw new HttpsError(
      'already-exists',
      `Duplicate course blocked: "${rawCode}" already exists in this programme.`
    );
  }

  const now = FieldValue.serverTimestamp();
  const payload = {
    facultyId,
    departmentId,
    programmeId,
    code: rawCode,
    normalizedCode,
    title,
    level,
    semester,
    lecturerIds,
    active,
    updatedAt: now,
  };

  if (id) {
    await db.collection('courses').doc(id).update(payload);
    await logAdminAction(
      actorUid,
      'update_structure',
      id,
      `Updated course: ${rawCode} - ${title}`
    );
    return { id };
  }

  const ref = await db.collection('courses').add({
    ...payload,
    createdAt: now,
  });
  await logAdminAction(
    actorUid,
    'create_structure',
    ref.id,
    `Created course: ${rawCode} - ${title}`
  );
  return { id: ref.id };
});
