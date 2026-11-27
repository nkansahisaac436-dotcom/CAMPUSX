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
import { db, functions } from '@/config/firebase';
import { AcademicLevel, SemesterNumber, UserProfile } from '@/types/models';
import { normalizeCourseCode } from '@/utils/normalize';

function isFunctionUnavailable(err: unknown): boolean {
  const code = (err as { code?: string })?.code ?? '';
  return (
    code === 'functions/not-found' ||
    code === 'functions/unavailable' ||
    code === 'functions/internal'
  );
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
    const now = serverTimestamp();
    if (payload.id) {
      await updateDoc(doc(db, 'faculties', payload.id), {
        name,
        nameLower: name.toLowerCase(),
        active: payload.active,
        updatedAt: now,
      });
      return payload.id;
    }
    const ref = await addDoc(collection(db, 'faculties'), {
      name,
      nameLower: name.toLowerCase(),
      active: payload.active,
      createdAt: now,
      updatedAt: now,
    });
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
    const now = serverTimestamp();
    if (payload.id) {
      await updateDoc(doc(db, 'departments', payload.id), {
        facultyId: payload.facultyId,
        name,
        nameLower: name.toLowerCase(),
        active: payload.active,
        updatedAt: now,
      });
      return payload.id;
    }
    const ref = await addDoc(collection(db, 'departments'), {
      facultyId: payload.facultyId,
      name,
      nameLower: name.toLowerCase(),
      active: payload.active,
      createdAt: now,
      updatedAt: now,
    });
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
    const now = serverTimestamp();
    if (payload.id) {
      await updateDoc(doc(db, 'programmes', payload.id), {
        facultyId: payload.facultyId,
        departmentId: payload.departmentId,
        name,
        nameLower: name.toLowerCase(),
        durationLevels: payload.durationLevels,
        active: payload.active,
        updatedAt: now,
      });
      return payload.id;
    }
    const ref = await addDoc(collection(db, 'programmes'), {
      facultyId: payload.facultyId,
      departmentId: payload.departmentId,
      name,
      nameLower: name.toLowerCase(),
      durationLevels: payload.durationLevels,
      active: payload.active,
      createdAt: now,
      updatedAt: now,
    });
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
    const rawCode = payload.code.trim().toUpperCase();
    const normalizedCode = normalizeCourseCode(rawCode);
    const title = payload.title.trim();
    if (!payload.programmeId || !normalizedCode || !title) {
      throw new Error('Programme, course code, and title are required.');
    }
    const dupSnap = await getDocs(
      query(
        collection(db, 'courses'),
        where('programmeId', '==', payload.programmeId),
        where('normalizedCode', '==', normalizedCode)
      )
    );
    if (!dupSnap.empty && dupSnap.docs[0].id !== payload.id) {
      throw new Error(
        `Duplicate course blocked: "${rawCode}" already exists in this programme.`
      );
    }
    const now = serverTimestamp();
    const docBody = {
      facultyId: payload.facultyId,
      departmentId: payload.departmentId,
      programmeId: payload.programmeId,
      code: rawCode,
      normalizedCode,
      title,
      level: payload.level,
      semester: payload.semester,
      lecturerIds: payload.lecturerIds,
      active: payload.active,
      updatedAt: now,
    };
    if (payload.id) {
      await updateDoc(doc(db, 'courses', payload.id), docBody);
      return payload.id;
    }
    const ref = await addDoc(collection(db, 'courses'), {
      ...docBody,
      createdAt: now,
    });
    return ref.id;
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
