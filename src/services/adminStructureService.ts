import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';
import { auth, db, functions } from '@/config/firebase';
import {
  AcademicLevel,
  SemesterNumber,
  UserProfile,
  UserRole,
} from '@/types/models';
import {
  normalizeCourseCode,
  normalizeStructureName,
} from '@/utils/normalize';

export type StructureKind = 'faculty' | 'department' | 'programme' | 'course';

export interface ArchiveImpact {
  departmentsCount: number;
  programmesCount: number;
  coursesCount: number;
  materialsCount: number;
}

function isFunctionUnavailable(err: unknown): boolean {
  const code = (err as { code?: string })?.code ?? '';
  return (
    code === 'functions/not-found' ||
    code === 'functions/unavailable' ||
    code === 'functions/internal'
  );
}

function makeProgrammeKey(departmentId: string, normalizedName: string): string {
  return `${departmentId}_${normalizedName.replace(/[^a-z0-9]+/g, '_')}`;
}

function makeCourseKey(programmeId: string, normalizedCode: string): string {
  return `${programmeId}_${normalizedCode}`;
}

async function getCurrentRole(): Promise<UserRole> {
  const user = auth.currentUser;
  if (!user) throw new Error('Authentication is required.');
  const token = await user.getIdTokenResult();
  if (token.claims.role) {
    return token.claims.role as UserRole;
  }
  const snap = await getDoc(doc(db, 'users', user.uid));
  return (snap.data()?.role as UserRole) ?? 'student';
}

export async function upsertFacultyRemote(payload: {
  id?: string;
  name: string;
  active: boolean;
}): Promise<string> {
  try {
    const fn = httpsCallable<typeof payload, { id: string }>(functions, 'upsertFaculty');
    const res = await fn(payload);
    return res.data.id;
  } catch (err) {
    if (!isFunctionUnavailable(err)) throw err;
    const name = payload.name.trim();
    if (!name) throw new Error('Faculty name is required.');
    const normalizedName = normalizeStructureName(name);
    const snap = await getDocs(collection(db, 'faculties'));
    const dup = snap.docs.find((d) => {
      const data = d.data();
      const norm = data.normalizedName ?? normalizeStructureName(String(data.name ?? ''));
      return d.id !== payload.id && norm === normalizedName;
    });
    if (dup) throw new Error(`Faculty "${name}" already exists.`);

    const uid = auth.currentUser?.uid ?? '';
    const now = serverTimestamp();
    const batch = writeBatch(db);
    if (payload.id) {
      batch.update(doc(db, 'faculties', payload.id), {
        name,
        nameLower: name.toLowerCase(),
        normalizedName,
        active: payload.active,
        updatedAt: now,
      });
      await batch.commit();
      return payload.id;
    }
    const ref = doc(collection(db, 'faculties'));
    batch.set(ref, {
      name,
      nameLower: name.toLowerCase(),
      normalizedName,
      active: payload.active,
      createdBy: uid,
      createdByRole: 'admin',
      createdAt: now,
      updatedAt: now,
    });
    await batch.commit();
    return ref.id;
  }
}

export async function upsertDepartmentRemote(payload: {
  id?: string;
  facultyId: string;
  name: string;
  active: boolean;
}): Promise<string> {
  try {
    const fn = httpsCallable<typeof payload, { id: string }>(
      functions,
      'upsertDepartment'
    );
    const res = await fn(payload);
    return res.data.id;
  } catch (err) {
    if (!isFunctionUnavailable(err)) throw err;
    const name = payload.name.trim();
    if (!payload.facultyId || !name) {
      throw new Error('Faculty and department name are required.');
    }
    const normalizedName = normalizeStructureName(name);
    const snap = await getDocs(
      query(collection(db, 'departments'), where('facultyId', '==', payload.facultyId))
    );
    const dup = snap.docs.find((d) => {
      const data = d.data();
      const norm = data.normalizedName ?? normalizeStructureName(String(data.name ?? ''));
      return d.id !== payload.id && norm === normalizedName;
    });
    if (dup) {
      throw new Error(`Department "${name}" already exists in this faculty.`);
    }

    const uid = auth.currentUser?.uid ?? '';
    const now = serverTimestamp();
    const batch = writeBatch(db);
    if (payload.id) {
      batch.update(doc(db, 'departments', payload.id), {
        facultyId: payload.facultyId,
        name,
        nameLower: name.toLowerCase(),
        normalizedName,
        active: payload.active,
        updatedAt: now,
      });
      await batch.commit();
      return payload.id;
    }
    const ref = doc(collection(db, 'departments'));
    batch.set(ref, {
      facultyId: payload.facultyId,
      name,
      nameLower: name.toLowerCase(),
      normalizedName,
      active: payload.active,
      createdBy: uid,
      createdByRole: 'admin',
      createdAt: now,
      updatedAt: now,
    });
    await batch.commit();
    return ref.id;
  }
}

export async function upsertProgrammeRemote(payload: {
  id?: string;
  facultyId: string;
  departmentId: string;
  name: string;
  durationLevels: number;
  active: boolean;
}): Promise<string> {
  try {
    const fn = httpsCallable<typeof payload, { id: string }>(functions, 'upsertProgramme');
    const res = await fn(payload);
    return res.data.id;
  } catch (err) {
    if (!isFunctionUnavailable(err)) throw err;
    const name = payload.name.trim();
    if (!payload.facultyId || !payload.departmentId || !name) {
      throw new Error('Faculty, department, and programme name are required.');
    }
    const normalizedName = normalizeStructureName(name);
    const dupSnap = await getDocs(
      query(
        collection(db, 'programmes'),
        where('departmentId', '==', payload.departmentId)
      )
    );
    const dup = dupSnap.docs.find((d) => {
      const data = d.data();
      if (data.active === false) return false;
      const norm = data.normalizedName ?? normalizeStructureName(String(data.name ?? ''));
      return d.id !== payload.id && norm === normalizedName;
    });
    if (dup) {
      throw new Error('This programme already exists. Please select it from the list.');
    }

    const uid = auth.currentUser?.uid ?? '';
    const role = await getCurrentRole();
    const now = serverTimestamp();
    const batch = writeBatch(db);
    const newKeyId = makeProgrammeKey(payload.departmentId, normalizedName);

    if (payload.id) {
      const existingSnap = await getDoc(doc(db, 'programmes', payload.id));
      const existing = existingSnap.data();
      const oldNorm =
        existing?.normalizedName ?? normalizeStructureName(String(existing?.name ?? ''));
      const oldKeyId = existing
        ? makeProgrammeKey(String(existing.departmentId), oldNorm)
        : newKeyId;

      batch.update(doc(db, 'programmes', payload.id), {
        facultyId: payload.facultyId,
        departmentId: payload.departmentId,
        name,
        nameLower: name.toLowerCase(),
        normalizedName,
        durationLevels: payload.durationLevels,
        active: role === 'admin' ? payload.active : existing?.active !== false,
        updatedAt: now,
      });
      if (oldKeyId !== newKeyId) {
        if (role === 'admin') {
          batch.delete(doc(db, 'programmeKeys', oldKeyId));
        }
        batch.set(doc(db, 'programmeKeys', newKeyId), {
          departmentId: payload.departmentId,
          normalizedName,
        });
      }
      await batch.commit();
      return payload.id;
    }

    const ref = doc(collection(db, 'programmes'));
    batch.set(ref, {
      facultyId: payload.facultyId,
      departmentId: payload.departmentId,
      name,
      nameLower: name.toLowerCase(),
      normalizedName,
      durationLevels: payload.durationLevels,
      active: true,
      createdBy: uid,
      createdByRole: role,
      createdAt: now,
      updatedAt: now,
    });
    batch.set(doc(db, 'programmeKeys', newKeyId), {
      departmentId: payload.departmentId,
      normalizedName,
    });
    await batch.commit();
    return ref.id;
  }
}

export async function upsertCourseRemote(payload: {
  id?: string;
  facultyId: string;
  departmentId: string;
  programmeId: string;
  code: string;
  title: string;
  level: AcademicLevel;
  semester: SemesterNumber;
  lecturerIds: string[];
  active: boolean;
}): Promise<string> {
  try {
    const fn = httpsCallable<typeof payload, { id: string }>(functions, 'upsertCourse');
    const res = await fn(payload);
    return res.data.id;
  } catch (err) {
    if (!isFunctionUnavailable(err)) throw err;
    const rawCode = payload.code.trim().toUpperCase().replace(/\s+/g, ' ');
    const normalizedCode = normalizeCourseCode(rawCode);
    const title = payload.title.trim();
    const normalizedTitle = normalizeStructureName(title);
    if (!payload.programmeId || !normalizedCode || !title) {
      throw new Error('Programme, course code, and title are required.');
    }

    const dupSnap = await getDocs(
      query(
        collection(db, 'courses'),
        where('programmeId', '==', payload.programmeId)
      )
    );
    const dup = dupSnap.docs.find((d) => {
      const data = d.data();
      if (data.active === false) return false;
      const norm = data.normalizedCode ?? normalizeCourseCode(String(data.code ?? ''));
      return d.id !== payload.id && norm === normalizedCode;
    });
    if (dup) {
      throw new Error(
        'This course already exists in this programme. Please select it from the list.'
      );
    }

    const uid = auth.currentUser?.uid ?? '';
    const role = await getCurrentRole();
    const lecturerIds =
      role === 'lecturer'
        ? Array.from(new Set([...payload.lecturerIds, uid]))
        : payload.lecturerIds;

    const now = serverTimestamp();
    const batch = writeBatch(db);
    const newKeyId = makeCourseKey(payload.programmeId, normalizedCode);

    if (payload.id) {
      const existingSnap = await getDoc(doc(db, 'courses', payload.id));
      const existing = existingSnap.data();
      const oldNorm =
        existing?.normalizedCode ?? normalizeCourseCode(String(existing?.code ?? ''));
      const oldKeyId = existing
        ? makeCourseKey(String(existing.programmeId), oldNorm)
        : newKeyId;

      batch.update(doc(db, 'courses', payload.id), {
        facultyId: payload.facultyId,
        departmentId: payload.departmentId,
        programmeId: payload.programmeId,
        code: rawCode,
        normalizedCode,
        title,
        normalizedTitle,
        level: payload.level,
        semester: payload.semester,
        lecturerIds,
        active: role === 'admin' ? payload.active : existing?.active !== false,
        updatedAt: now,
      });
      if (oldKeyId !== newKeyId) {
        if (role === 'admin') {
          batch.delete(doc(db, 'courseKeys', oldKeyId));
        }
        batch.set(doc(db, 'courseKeys', newKeyId), {
          programmeId: payload.programmeId,
          normalizedCode,
        });
      }
      await batch.commit();
      return payload.id;
    }

    const ref = doc(collection(db, 'courses'));
    batch.set(ref, {
      facultyId: payload.facultyId,
      departmentId: payload.departmentId,
      programmeId: payload.programmeId,
      code: rawCode,
      normalizedCode,
      title,
      normalizedTitle,
      level: payload.level,
      semester: payload.semester,
      lecturerIds,
      active: true,
      createdBy: uid,
      createdByRole: role,
      createdAt: now,
      updatedAt: now,
    });
    batch.set(doc(db, 'courseKeys', newKeyId), {
      programmeId: payload.programmeId,
      normalizedCode,
    });
    await batch.commit();
    return ref.id;
  }
}

export async function getStructureArchiveImpact(
  kind: StructureKind,
  id: string
): Promise<ArchiveImpact> {
  const [deptsSnap, progsSnap, coursesSnap, matsSnap] = await Promise.all([
    getDocs(collection(db, 'departments')),
    getDocs(collection(db, 'programmes')),
    getDocs(collection(db, 'courses')),
    getDocs(collection(db, 'materials')),
  ]);

  const activeDepts = deptsSnap.docs.filter((d) => d.data().active !== false);
  const activeProgs = progsSnap.docs.filter((p) => p.data().active !== false);
  const activeCourses = coursesSnap.docs.filter((c) => c.data().active !== false);
  const activeMats = matsSnap.docs.filter((m) => m.data().status === 'published');

  if (kind === 'faculty') {
    const depts = activeDepts.filter((d) => d.data().facultyId === id);
    const progs = activeProgs.filter((p) => p.data().facultyId === id);
    const courses = activeCourses.filter((c) => c.data().facultyId === id);
    const courseIds = new Set(courses.map((c) => c.id));
    const mats = activeMats.filter((m) => courseIds.has(String(m.data().courseId)));
    return {
      departmentsCount: depts.length,
      programmesCount: progs.length,
      coursesCount: courses.length,
      materialsCount: mats.length,
    };
  }

  if (kind === 'department') {
    const progs = activeProgs.filter((p) => p.data().departmentId === id);
    const courses = activeCourses.filter((c) => c.data().departmentId === id);
    const courseIds = new Set(courses.map((c) => c.id));
    const mats = activeMats.filter((m) => courseIds.has(String(m.data().courseId)));
    return {
      departmentsCount: 0,
      programmesCount: progs.length,
      coursesCount: courses.length,
      materialsCount: mats.length,
    };
  }

  if (kind === 'programme') {
    const courses = activeCourses.filter((c) => c.data().programmeId === id);
    const courseIds = new Set(courses.map((c) => c.id));
    const mats = activeMats.filter((m) => courseIds.has(String(m.data().courseId)));
    return {
      departmentsCount: 0,
      programmesCount: 0,
      coursesCount: courses.length,
      materialsCount: mats.length,
    };
  }

  const mats = activeMats.filter((m) => m.data().courseId === id);
  return {
    departmentsCount: 0,
    programmesCount: 0,
    coursesCount: 0,
    materialsCount: mats.length,
  };
}

export async function archiveStructureItemRemote(
  kind: StructureKind,
  id: string
): Promise<void> {
  try {
    const fn = httpsCallable<{ kind: StructureKind; id: string }, { ok: boolean }>(
      functions,
      'archiveStructureItem'
    );
    await fn({ kind, id });
  } catch (err) {
    if (!isFunctionUnavailable(err)) throw err;
    const actorUid = auth.currentUser?.uid ?? '';
    const now = serverTimestamp();
    const batch = writeBatch(db);
    const courseIdsToHide: string[] = [];

    if (kind === 'faculty') {
      batch.update(doc(db, 'faculties', id), {
        active: false,
        archivedAt: now,
        archivedBy: actorUid,
        updatedAt: now,
      });
      const [depts, progs, crs] = await Promise.all([
        getDocs(query(collection(db, 'departments'), where('facultyId', '==', id))),
        getDocs(query(collection(db, 'programmes'), where('facultyId', '==', id))),
        getDocs(query(collection(db, 'courses'), where('facultyId', '==', id))),
      ]);
      depts.docs.forEach((d) => {
        if (d.data().active !== false) {
          batch.update(d.ref, {
            active: false,
            archivedAt: now,
            archivedBy: actorUid,
            archivedByParentId: id,
            updatedAt: now,
          });
        }
      });
      progs.docs.forEach((p) => {
        if (p.data().active !== false) {
          batch.update(p.ref, {
            active: false,
            archivedAt: now,
            archivedBy: actorUid,
            archivedByParentId: id,
            updatedAt: now,
          });
          const norm = p.data().normalizedName ?? normalizeStructureName(String(p.data().name ?? ''));
          batch.delete(doc(db, 'programmeKeys', makeProgrammeKey(String(p.data().departmentId), norm)));
        }
      });
      crs.docs.forEach((c) => {
        if (c.data().active !== false) {
          courseIdsToHide.push(c.id);
          batch.update(c.ref, {
            active: false,
            archivedAt: now,
            archivedBy: actorUid,
            archivedByParentId: id,
            updatedAt: now,
          });
          const norm = c.data().normalizedCode ?? normalizeCourseCode(String(c.data().code ?? ''));
          batch.delete(doc(db, 'courseKeys', makeCourseKey(String(c.data().programmeId), norm)));
        }
      });
    } else if (kind === 'department') {
      batch.update(doc(db, 'departments', id), {
        active: false,
        archivedAt: now,
        archivedBy: actorUid,
        updatedAt: now,
      });
      const [progs, crs] = await Promise.all([
        getDocs(query(collection(db, 'programmes'), where('departmentId', '==', id))),
        getDocs(query(collection(db, 'courses'), where('departmentId', '==', id))),
      ]);
      progs.docs.forEach((p) => {
        if (p.data().active !== false) {
          batch.update(p.ref, {
            active: false,
            archivedAt: now,
            archivedBy: actorUid,
            archivedByParentId: id,
            updatedAt: now,
          });
          const norm = p.data().normalizedName ?? normalizeStructureName(String(p.data().name ?? ''));
          batch.delete(doc(db, 'programmeKeys', makeProgrammeKey(id, norm)));
        }
      });
      crs.docs.forEach((c) => {
        if (c.data().active !== false) {
          courseIdsToHide.push(c.id);
          batch.update(c.ref, {
            active: false,
            archivedAt: now,
            archivedBy: actorUid,
            archivedByParentId: id,
            updatedAt: now,
          });
          const norm = c.data().normalizedCode ?? normalizeCourseCode(String(c.data().code ?? ''));
          batch.delete(doc(db, 'courseKeys', makeCourseKey(String(c.data().programmeId), norm)));
        }
      });
    } else if (kind === 'programme') {
      const progSnap = await getDoc(doc(db, 'programmes', id));
      const progData = progSnap.data();
      batch.update(doc(db, 'programmes', id), {
        active: false,
        archivedAt: now,
        archivedBy: actorUid,
        updatedAt: now,
      });
      if (progData) {
        const norm = progData.normalizedName ?? normalizeStructureName(String(progData.name ?? ''));
        batch.delete(doc(db, 'programmeKeys', makeProgrammeKey(String(progData.departmentId), norm)));
      }
      const crs = await getDocs(
        query(collection(db, 'courses'), where('programmeId', '==', id))
      );
      crs.docs.forEach((c) => {
        if (c.data().active !== false) {
          courseIdsToHide.push(c.id);
          batch.update(c.ref, {
            active: false,
            archivedAt: now,
            archivedBy: actorUid,
            archivedByParentId: id,
            updatedAt: now,
          });
          const norm = c.data().normalizedCode ?? normalizeCourseCode(String(c.data().code ?? ''));
          batch.delete(doc(db, 'courseKeys', makeCourseKey(id, norm)));
        }
      });
    } else {
      const cSnap = await getDoc(doc(db, 'courses', id));
      const cData = cSnap.data();
      courseIdsToHide.push(id);
      batch.update(doc(db, 'courses', id), {
        active: false,
        archivedAt: now,
        archivedBy: actorUid,
        updatedAt: now,
      });
      if (cData) {
        const norm = cData.normalizedCode ?? normalizeCourseCode(String(cData.code ?? ''));
        batch.delete(doc(db, 'courseKeys', makeCourseKey(String(cData.programmeId), norm)));
      }
    }

    for (const cid of courseIdsToHide) {
      const mats = await getDocs(
        query(
          collection(db, 'materials'),
          where('courseId', '==', cid),
          where('status', '==', 'published')
        )
      );
      mats.docs.forEach((m) => {
        batch.update(m.ref, {
          status: 'hidden',
          archivedByParentId: id,
          updatedAt: now,
        });
      });
    }

    await batch.commit();
  }
}

export async function restoreStructureItemRemote(
  kind: StructureKind,
  id: string
): Promise<void> {
  try {
    const fn = httpsCallable<{ kind: StructureKind; id: string }, { ok: boolean }>(
      functions,
      'restoreStructureItem'
    );
    await fn({ kind, id });
  } catch (err) {
    if (!isFunctionUnavailable(err)) throw err;
    const now = serverTimestamp();
    const batch = writeBatch(db);
    const col =
      kind === 'faculty'
        ? 'faculties'
        : kind === 'department'
          ? 'departments'
          : kind === 'programme'
            ? 'programmes'
            : 'courses';
    const targetSnap = await getDoc(doc(db, col, id));
    const targetData = targetSnap.data();

    batch.update(doc(db, col, id), {
      active: true,
      archivedAt: null,
      archivedBy: null,
      archivedByParentId: null,
      removalRequestedAt: null,
      removalRequestedBy: null,
      removalRequestReason: null,
      updatedAt: now,
    });

    if (kind === 'programme' && targetData) {
      const norm = targetData.normalizedName ?? normalizeStructureName(String(targetData.name ?? ''));
      batch.set(doc(db, 'programmeKeys', makeProgrammeKey(String(targetData.departmentId), norm)), {
        departmentId: targetData.departmentId,
        normalizedName: norm,
      });
    } else if (kind === 'course' && targetData) {
      const norm = targetData.normalizedCode ?? normalizeCourseCode(String(targetData.code ?? ''));
      batch.set(doc(db, 'courseKeys', makeCourseKey(String(targetData.programmeId), norm)), {
        programmeId: targetData.programmeId,
        normalizedCode: norm,
      });
    }

    for (const childCol of ['departments', 'programmes', 'courses']) {
      const childSnap = await getDocs(
        query(collection(db, childCol), where('archivedByParentId', '==', id))
      );
      childSnap.docs.forEach((child) => {
        batch.update(child.ref, {
          active: true,
          archivedAt: null,
          archivedBy: null,
          archivedByParentId: null,
          updatedAt: now,
        });
        if (childCol === 'programmes') {
          const norm = child.data().normalizedName ?? normalizeStructureName(String(child.data().name ?? ''));
          batch.set(doc(db, 'programmeKeys', makeProgrammeKey(String(child.data().departmentId), norm)), {
            departmentId: child.data().departmentId,
            normalizedName: norm,
          });
        } else if (childCol === 'courses') {
          const norm = child.data().normalizedCode ?? normalizeCourseCode(String(child.data().code ?? ''));
          batch.set(doc(db, 'courseKeys', makeCourseKey(String(child.data().programmeId), norm)), {
            programmeId: child.data().programmeId,
            normalizedCode: norm,
          });
        }
      });
    }

    const matSnap = await getDocs(
      query(collection(db, 'materials'), where('archivedByParentId', '==', id))
    );
    matSnap.docs.forEach((m) => {
      batch.update(m.ref, {
        status: 'published',
        archivedByParentId: null,
        updatedAt: now,
      });
    });

    await batch.commit();
  }
}

export async function requestStructureRemovalRemote(
  kind: 'programme' | 'course',
  id: string,
  reason = ''
): Promise<void> {
  try {
    const fn = httpsCallable<
      { kind: 'programme' | 'course'; id: string; reason: string },
      { ok: boolean }
    >(functions, 'requestStructureRemoval');
    await fn({ kind, id, reason });
  } catch (err) {
    if (!isFunctionUnavailable(err)) throw err;
    const col = kind === 'programme' ? 'programmes' : 'courses';
    await updateDoc(doc(db, col, id), {
      removalRequestedAt: serverTimestamp(),
      removalRequestedBy: auth.currentUser?.uid ?? '',
      removalRequestReason: reason || 'Requested by creator',
      updatedAt: serverTimestamp(),
    });
  }
}

export async function fetchActiveLecturers(): Promise<UserProfile[]> {
  const snap = await getDocs(
    query(
      collection(db, 'users'),
      where('role', '==', 'lecturer'),
      where('status', '==', 'active')
    )
  );
  return snap.docs
    .map((d) => ({ uid: d.id, ...(d.data() as Omit<UserProfile, 'uid'>) }))
    .sort((a, b) => a.fullName.localeCompare(b.fullName));
}
