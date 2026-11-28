import * as admin from 'firebase-admin';
import { FieldValue } from 'firebase-admin/firestore';
import { CallableRequest, HttpsError, onCall } from 'firebase-functions/v2/https';

type UserRole = 'admin' | 'lecturer';

function assertActiveAdmin(request: CallableRequest): string {
  if (!request.auth) {
    throw new HttpsError('unauthenticated', 'Authentication is required.');
  }
  if (
    request.auth.token.role !== 'admin' ||
    request.auth.token.status !== 'active'
  ) {
    throw new HttpsError(
      'permission-denied',
      'Only active admins can create or edit faculties and departments.'
    );
  }
  return request.auth.uid;
}

function assertActiveAdminOrLecturer(request: CallableRequest): {
  uid: string;
  role: UserRole;
} {
  if (!request.auth) {
    throw new HttpsError('unauthenticated', 'Authentication is required.');
  }
  const role = String(request.auth.token.role ?? '');
  const status = String(request.auth.token.status ?? '');
  if (status !== 'active' || (role !== 'admin' && role !== 'lecturer')) {
    throw new HttpsError(
      'permission-denied',
      'Only active admins or lecturers can manage programmes and courses.'
    );
  }
  return { uid: request.auth.uid, role: role as UserRole };
}

function normalizeCourseCode(code: string): string {
  return code.trim().toUpperCase().replace(/[\s.-]+/g, '');
}

function normalizeStructureName(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/\./g, '')
    .replace(/\s+/g, ' ');
}

function makeProgrammeKey(departmentId: string, normalizedName: string): string {
  return `${departmentId}_${normalizedName.replace(/[^a-z0-9]+/g, '_')}`;
}

function makeCourseKey(programmeId: string, normalizedCode: string): string {
  return `${programmeId}_${normalizedCode}`;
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

  const normalizedName = normalizeStructureName(name);
  const db = admin.firestore();
  const existingSnaps = await db.collection('faculties').get();
  const dup = existingSnaps.docs.find((d) => {
    const data = d.data();
    const norm = data.normalizedName ?? normalizeStructureName(String(data.name ?? ''));
    return d.id !== id && norm === normalizedName;
  });

  if (dup) {
    throw new HttpsError('already-exists', `Faculty "${name}" already exists.`);
  }

  const now = FieldValue.serverTimestamp();
  if (id) {
    await db.collection('faculties').doc(id).update({
      name,
      nameLower: name.toLowerCase(),
      normalizedName,
      active,
      updatedAt: now,
    });
    await logAdminAction(actorUid, 'update_structure', id, `Updated faculty: ${name}`);
    return { id };
  }

  const ref = await db.collection('faculties').add({
    name,
    nameLower: name.toLowerCase(),
    normalizedName,
    active,
    createdBy: actorUid,
    createdByRole: 'admin',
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
  const facSnap = await db.collection('faculties').doc(facultyId).get();
  if (!facSnap.exists) {
    throw new HttpsError('not-found', 'Selected faculty does not exist.');
  }

  const normalizedName = normalizeStructureName(name);
  const deptSnaps = await db
    .collection('departments')
    .where('facultyId', '==', facultyId)
    .get();

  const dup = deptSnaps.docs.find((d) => {
    const data = d.data();
    const norm = data.normalizedName ?? normalizeStructureName(String(data.name ?? ''));
    return d.id !== id && norm === normalizedName;
  });

  if (dup) {
    throw new HttpsError(
      'already-exists',
      `Department "${name}" already exists in this faculty.`
    );
  }

  const now = FieldValue.serverTimestamp();
  if (id) {
    await db.collection('departments').doc(id).update({
      facultyId,
      name,
      nameLower: name.toLowerCase(),
      normalizedName,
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
    normalizedName,
    active,
    createdBy: actorUid,
    createdByRole: 'admin',
    createdAt: now,
    updatedAt: now,
  });
  await logAdminAction(actorUid, 'create_structure', ref.id, `Created department: ${name}`);
  return { id: ref.id };
});

export const upsertProgramme = onCall(async (request) => {
  const { uid, role } = assertActiveAdminOrLecturer(request);
  const id = typeof request.data?.id === 'string' ? request.data.id.trim() : '';
  const facultyId = String(request.data?.facultyId ?? '').trim();
  const departmentId = String(request.data?.departmentId ?? '').trim();
  const name = String(request.data?.name ?? '').trim();
  const durationLevels = Number(request.data?.durationLevels ?? 4);
  const requestedActive = request.data?.active !== false;

  if (!facultyId || !departmentId || !name) {
    throw new HttpsError(
      'invalid-argument',
      'Faculty, department, and programme name are required.'
    );
  }

  const db = admin.firestore();
  const [facSnap, deptSnap] = await Promise.all([
    db.collection('faculties').doc(facultyId).get(),
    db.collection('departments').doc(departmentId).get(),
  ]);
  if (!facSnap.exists || !deptSnap.exists || deptSnap.data()?.facultyId !== facultyId) {
    throw new HttpsError('failed-precondition', 'Selected faculty and department are invalid.');
  }

  const normalizedName = normalizeStructureName(name);
  const progSnaps = await db
    .collection('programmes')
    .where('departmentId', '==', departmentId)
    .get();

  const dup = progSnaps.docs.find((d) => {
    const data = d.data();
    if (data.active === false) return false;
    const norm = data.normalizedName ?? normalizeStructureName(String(data.name ?? ''));
    return d.id !== id && norm === normalizedName;
  });

  if (dup) {
    throw new HttpsError(
      'already-exists',
      'This programme already exists. Please select it from the list.'
    );
  }

  const now = FieldValue.serverTimestamp();
  const validLevels = [1, 2, 3, 4].includes(durationLevels) ? durationLevels : 4;
  const newKeyId = makeProgrammeKey(departmentId, normalizedName);

  if (id) {
    const existingRef = db.collection('programmes').doc(id);
    const existingSnap = await existingRef.get();
    if (!existingSnap.exists) {
      throw new HttpsError('not-found', 'Programme not found.');
    }
    const existing = existingSnap.data()!;
    if (role === 'lecturer') {
      if (existing.createdBy !== uid) {
        throw new HttpsError(
          'permission-denied',
          'You can only edit programmes that you created.'
        );
      }
      if (requestedActive !== (existing.active !== false)) {
        throw new HttpsError(
          'permission-denied',
          'Lecturers cannot archive or delete programmes. Request removal instead.'
        );
      }
    }

    const oldNormalized =
      existing.normalizedName ?? normalizeStructureName(String(existing.name ?? ''));
    const oldKeyId = makeProgrammeKey(String(existing.departmentId), oldNormalized);

    const batch = db.batch();
    batch.update(existingRef, {
      facultyId,
      departmentId,
      name,
      nameLower: name.toLowerCase(),
      normalizedName,
      durationLevels: validLevels,
      active: role === 'admin' ? requestedActive : existing.active !== false,
      updatedAt: now,
    });
    if (oldKeyId !== newKeyId) {
      batch.delete(db.collection('programmeKeys').doc(oldKeyId));
      batch.set(db.collection('programmeKeys').doc(newKeyId), {
        departmentId,
        normalizedName,
      });
    }
    await batch.commit();

    if (role === 'admin') {
      await logAdminAction(actorUidSafe(uid), 'update_structure', id, `Updated programme: ${name}`);
    }
    return { id };
  }

  const progRef = db.collection('programmes').doc();
  const batch = db.batch();
  batch.set(progRef, {
    facultyId,
    departmentId,
    name,
    nameLower: name.toLowerCase(),
    normalizedName,
    durationLevels: validLevels,
    active: true,
    createdBy: uid,
    createdByRole: role,
    createdAt: now,
    updatedAt: now,
  });
  batch.set(db.collection('programmeKeys').doc(newKeyId), {
    departmentId,
    normalizedName,
  });
  await batch.commit();

  if (role === 'admin') {
    await logAdminAction(uid, 'create_structure', progRef.id, `Created programme: ${name}`);
  }
  return { id: progRef.id };
});

function actorUidSafe(uid: string): string {
  return uid;
}

export const upsertCourse = onCall(async (request) => {
  const { uid, role } = assertActiveAdminOrLecturer(request);
  const id = typeof request.data?.id === 'string' ? request.data.id.trim() : '';
  const facultyId = String(request.data?.facultyId ?? '').trim();
  const departmentId = String(request.data?.departmentId ?? '').trim();
  const programmeId = String(request.data?.programmeId ?? '').trim();
  const rawCode = String(request.data?.code ?? '').trim().toUpperCase().replace(/\s+/g, ' ');
  const title = String(request.data?.title ?? '').trim();
  const level = Number(request.data?.level);
  const semester = Number(request.data?.semester);
  const inputLecturerIds = Array.isArray(request.data?.lecturerIds)
    ? request.data.lecturerIds.map((x: unknown) => String(x)).filter(Boolean)
    : [];
  const lecturerIds =
    role === 'lecturer'
      ? Array.from(new Set([...inputLecturerIds, uid]))
      : inputLecturerIds;
  const requestedActive = request.data?.active !== false;

  const normalizedCode = normalizeCourseCode(rawCode);
  const normalizedTitle = normalizeStructureName(title);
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
  const [facSnap, deptSnap, progSnap] = await Promise.all([
    db.collection('faculties').doc(facultyId).get(),
    db.collection('departments').doc(departmentId).get(),
    db.collection('programmes').doc(programmeId).get(),
  ]);

  if (
    !facSnap.exists ||
    !deptSnap.exists ||
    !progSnap.exists ||
    deptSnap.data()?.facultyId !== facultyId ||
    progSnap.data()?.departmentId !== departmentId
  ) {
    throw new HttpsError(
      'failed-precondition',
      'Selected faculty, department, and programme hierarchy is invalid.'
    );
  }

  const courseSnaps = await db
    .collection('courses')
    .where('programmeId', '==', programmeId)
    .get();

  const dup = courseSnaps.docs.find((d) => {
    const data = d.data();
    if (data.active === false) return false;
    const norm = data.normalizedCode ?? normalizeCourseCode(String(data.code ?? ''));
    return d.id !== id && norm === normalizedCode;
  });

  if (dup) {
    throw new HttpsError(
      'already-exists',
      'This course already exists in this programme. Please select it from the list.'
    );
  }

  const now = FieldValue.serverTimestamp();
  const newKeyId = makeCourseKey(programmeId, normalizedCode);

  if (id) {
    const existingRef = db.collection('courses').doc(id);
    const existingSnap = await existingRef.get();
    if (!existingSnap.exists) {
      throw new HttpsError('not-found', 'Course not found.');
    }
    const existing = existingSnap.data()!;
    if (role === 'lecturer') {
      if (existing.createdBy !== uid) {
        throw new HttpsError(
          'permission-denied',
          'You can only edit courses that you created.'
        );
      }
      if (requestedActive !== (existing.active !== false)) {
        throw new HttpsError(
          'permission-denied',
          'Lecturers cannot archive or delete courses. Request removal instead.'
        );
      }
    }

    const oldNorm =
      existing.normalizedCode ?? normalizeCourseCode(String(existing.code ?? ''));
    const oldKeyId = makeCourseKey(String(existing.programmeId), oldNorm);

    const batch = db.batch();
    batch.update(existingRef, {
      facultyId,
      departmentId,
      programmeId,
      code: rawCode,
      normalizedCode,
      title,
      normalizedTitle,
      level,
      semester,
      lecturerIds,
      active: role === 'admin' ? requestedActive : existing.active !== false,
      updatedAt: now,
    });
    if (oldKeyId !== newKeyId) {
      batch.delete(db.collection('courseKeys').doc(oldKeyId));
      batch.set(db.collection('courseKeys').doc(newKeyId), {
        programmeId,
        normalizedCode,
      });
    }
    await batch.commit();

    if (role === 'admin') {
      await logAdminAction(uid, 'update_structure', id, `Updated course: ${rawCode} - ${title}`);
    }
    return { id };
  }

  const courseRef = db.collection('courses').doc();
  const batch = db.batch();
  batch.set(courseRef, {
    facultyId,
    departmentId,
    programmeId,
    code: rawCode,
    normalizedCode,
    title,
    normalizedTitle,
    level,
    semester,
    lecturerIds,
    active: true,
    createdBy: uid,
    createdByRole: role,
    createdAt: now,
    updatedAt: now,
  });
  batch.set(db.collection('courseKeys').doc(newKeyId), {
    programmeId,
    normalizedCode,
  });
  await batch.commit();

  if (role === 'admin') {
    await logAdminAction(
      uid,
      'create_structure',
      courseRef.id,
      `Created course: ${rawCode} - ${title}`
    );
  }
  return { id: courseRef.id };
});

type StructureKind = 'faculty' | 'department' | 'programme' | 'course';

/**
 * Admin-only cascading soft-archive so no orphaned courses or materials remain visible.
 */
export const archiveStructureItem = onCall(async (request) => {
  const actorUid = assertActiveAdmin(request);
  const kind = String(request.data?.kind ?? '') as StructureKind;
  const id = String(request.data?.id ?? '').trim();

  if (!['faculty', 'department', 'programme', 'course'].includes(kind) || !id) {
    throw new HttpsError('invalid-argument', 'Valid structure kind and id are required.');
  }

  const db = admin.firestore();
  const now = FieldValue.serverTimestamp();
  const batch = db.batch();

  const collectCourseIds: string[] = [];

  if (kind === 'faculty') {
    batch.update(db.collection('faculties').doc(id), {
      active: false,
      archivedAt: now,
      archivedBy: actorUid,
      updatedAt: now,
    });
    const depts = await db.collection('departments').where('facultyId', '==', id).get();
    for (const d of depts.docs) {
      if (d.data().active !== false) {
        batch.update(d.ref, {
          active: false,
          archivedAt: now,
          archivedBy: actorUid,
          archivedByParentId: id,
          updatedAt: now,
        });
      }
    }
    const progs = await db.collection('programmes').where('facultyId', '==', id).get();
    for (const p of progs.docs) {
      if (p.data().active !== false) {
        batch.update(p.ref, {
          active: false,
          archivedAt: now,
          archivedBy: actorUid,
          archivedByParentId: id,
          updatedAt: now,
        });
        const norm = p.data().normalizedName ?? normalizeStructureName(String(p.data().name ?? ''));
        batch.delete(db.collection('programmeKeys').doc(makeProgrammeKey(String(p.data().departmentId), norm)));
      }
    }
    const crs = await db.collection('courses').where('facultyId', '==', id).get();
    for (const c of crs.docs) {
      if (c.data().active !== false) {
        collectCourseIds.push(c.id);
        batch.update(c.ref, {
          active: false,
          archivedAt: now,
          archivedBy: actorUid,
          archivedByParentId: id,
          updatedAt: now,
        });
        const norm = c.data().normalizedCode ?? normalizeCourseCode(String(c.data().code ?? ''));
        batch.delete(db.collection('courseKeys').doc(makeCourseKey(String(c.data().programmeId), norm)));
      }
    }
  } else if (kind === 'department') {
    batch.update(db.collection('departments').doc(id), {
      active: false,
      archivedAt: now,
      archivedBy: actorUid,
      updatedAt: now,
    });
    const progs = await db.collection('programmes').where('departmentId', '==', id).get();
    for (const p of progs.docs) {
      if (p.data().active !== false) {
        batch.update(p.ref, {
          active: false,
          archivedAt: now,
          archivedBy: actorUid,
          archivedByParentId: id,
          updatedAt: now,
        });
        const norm = p.data().normalizedName ?? normalizeStructureName(String(p.data().name ?? ''));
        batch.delete(db.collection('programmeKeys').doc(makeProgrammeKey(id, norm)));
      }
    }
    const crs = await db.collection('courses').where('departmentId', '==', id).get();
    for (const c of crs.docs) {
      if (c.data().active !== false) {
        collectCourseIds.push(c.id);
        batch.update(c.ref, {
          active: false,
          archivedAt: now,
          archivedBy: actorUid,
          archivedByParentId: id,
          updatedAt: now,
        });
        const norm = c.data().normalizedCode ?? normalizeCourseCode(String(c.data().code ?? ''));
        batch.delete(db.collection('courseKeys').doc(makeCourseKey(String(c.data().programmeId), norm)));
      }
    }
  } else if (kind === 'programme') {
    const progRef = db.collection('programmes').doc(id);
    const progSnap = await progRef.get();
    if (!progSnap.exists) throw new HttpsError('not-found', 'Programme not found.');
    const progData = progSnap.data()!;
    batch.update(progRef, {
      active: false,
      archivedAt: now,
      archivedBy: actorUid,
      updatedAt: now,
    });
    const progNorm = progData.normalizedName ?? normalizeStructureName(String(progData.name ?? ''));
    batch.delete(db.collection('programmeKeys').doc(makeProgrammeKey(String(progData.departmentId), progNorm)));

    const crs = await db.collection('courses').where('programmeId', '==', id).get();
    for (const c of crs.docs) {
      if (c.data().active !== false) {
        collectCourseIds.push(c.id);
        batch.update(c.ref, {
          active: false,
          archivedAt: now,
          archivedBy: actorUid,
          archivedByParentId: id,
          updatedAt: now,
        });
        const norm = c.data().normalizedCode ?? normalizeCourseCode(String(c.data().code ?? ''));
        batch.delete(db.collection('courseKeys').doc(makeCourseKey(id, norm)));
      }
    }
  } else {
    const courseRef = db.collection('courses').doc(id);
    const courseSnap = await courseRef.get();
    if (!courseSnap.exists) throw new HttpsError('not-found', 'Course not found.');
    const cData = courseSnap.data()!;
    collectCourseIds.push(id);
    batch.update(courseRef, {
      active: false,
      archivedAt: now,
      archivedBy: actorUid,
      updatedAt: now,
    });
    const norm = cData.normalizedCode ?? normalizeCourseCode(String(cData.code ?? ''));
    batch.delete(db.collection('courseKeys').doc(makeCourseKey(String(cData.programmeId), norm)));
  }

  for (const cid of collectCourseIds) {
    const mats = await db
      .collection('materials')
      .where('courseId', '==', cid)
      .where('status', '==', 'published')
      .get();
    for (const m of mats.docs) {
      batch.update(m.ref, {
        status: 'hidden',
        archivedByParentId: id,
        updatedAt: now,
      });
    }
  }

  await batch.commit();
  await logAdminAction(actorUid, 'archive_structure', id, `Archived ${kind}: ${id}`);
  return { ok: true };
});

/**
 * Admin-only restore for an archived structure item and any children archived with it.
 */
export const restoreStructureItem = onCall(async (request) => {
  const actorUid = assertActiveAdmin(request);
  const kind = String(request.data?.kind ?? '') as StructureKind;
  const id = String(request.data?.id ?? '').trim();

  if (!['faculty', 'department', 'programme', 'course'].includes(kind) || !id) {
    throw new HttpsError('invalid-argument', 'Valid structure kind and id are required.');
  }

  const db = admin.firestore();
  const now = FieldValue.serverTimestamp();
  const batch = db.batch();

  const collectionName =
    kind === 'faculty'
      ? 'faculties'
      : kind === 'department'
        ? 'departments'
        : kind === 'programme'
          ? 'programmes'
          : 'courses';

  const targetRef = db.collection(collectionName).doc(id);
  const targetSnap = await targetRef.get();
  if (!targetSnap.exists) {
    throw new HttpsError('not-found', 'Item not found.');
  }
  const targetData = targetSnap.data()!;

  batch.update(targetRef, {
    active: true,
    archivedAt: null,
    archivedBy: null,
    archivedByParentId: null,
    removalRequestedAt: null,
    removalRequestedBy: null,
    removalRequestReason: null,
    updatedAt: now,
  });

  if (kind === 'programme') {
    const norm = targetData.normalizedName ?? normalizeStructureName(String(targetData.name ?? ''));
    batch.set(db.collection('programmeKeys').doc(makeProgrammeKey(String(targetData.departmentId), norm)), {
      departmentId: targetData.departmentId,
      normalizedName: norm,
    });
  } else if (kind === 'course') {
    const norm = targetData.normalizedCode ?? normalizeCourseCode(String(targetData.code ?? ''));
    batch.set(db.collection('courseKeys').doc(makeCourseKey(String(targetData.programmeId), norm)), {
      programmeId: targetData.programmeId,
      normalizedCode: norm,
    });
  }

  for (const childCol of ['departments', 'programmes', 'courses']) {
    const childSnap = await db
      .collection(childCol)
      .where('archivedByParentId', '==', id)
      .get();
    for (const child of childSnap.docs) {
      batch.update(child.ref, {
        active: true,
        archivedAt: null,
        archivedBy: null,
        archivedByParentId: null,
        updatedAt: now,
      });
      if (childCol === 'programmes') {
        const norm = child.data().normalizedName ?? normalizeStructureName(String(child.data().name ?? ''));
        batch.set(db.collection('programmeKeys').doc(makeProgrammeKey(String(child.data().departmentId), norm)), {
          departmentId: child.data().departmentId,
          normalizedName: norm,
        });
      } else if (childCol === 'courses') {
        const norm = child.data().normalizedCode ?? normalizeCourseCode(String(child.data().code ?? ''));
        batch.set(db.collection('courseKeys').doc(makeCourseKey(String(child.data().programmeId), norm)), {
          programmeId: child.data().programmeId,
          normalizedCode: norm,
        });
      }
    }
  }

  const matSnap = await db
    .collection('materials')
    .where('archivedByParentId', '==', id)
    .get();
  for (const m of matSnap.docs) {
    batch.update(m.ref, {
      status: 'published',
      archivedByParentId: null,
      updatedAt: now,
    });
  }

  await batch.commit();
  await logAdminAction(actorUid, 'restore_structure', id, `Restored ${kind}: ${id}`);
  return { ok: true };
});

/**
 * Allows a lecturer to request removal of a programme or course they created (cannot delete directly).
 */
export const requestStructureRemoval = onCall(async (request) => {
  const { uid } = assertActiveAdminOrLecturer(request);
  const kind = String(request.data?.kind ?? '');
  const id = String(request.data?.id ?? '').trim();
  const reason = String(request.data?.reason ?? '').trim();

  if ((kind !== 'programme' && kind !== 'course') || !id) {
    throw new HttpsError('invalid-argument', 'Valid kind and id are required.');
  }

  const col = kind === 'programme' ? 'programmes' : 'courses';
  const ref = admin.firestore().collection(col).doc(id);
  const snap = await ref.get();
  if (!snap.exists) {
    throw new HttpsError('not-found', 'Item not found.');
  }
  if (snap.data()?.createdBy !== uid) {
    throw new HttpsError(
      'permission-denied',
      'You can only request removal for items you created.'
    );
  }

  await ref.update({
    removalRequestedAt: FieldValue.serverTimestamp(),
    removalRequestedBy: uid,
    removalRequestReason: reason || 'Requested by creator',
    updatedAt: FieldValue.serverTimestamp(),
  });

  return { ok: true };
});
