import { collection, getDocs, query, where } from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';
import { db, functions } from '@/config/firebase';
import { AcademicLevel, SemesterNumber, UserProfile } from '@/types/models';

export async function upsertFacultyRemote(payload: {
  id?: string;
  name: string;
  active: boolean;
}): Promise<string> {
  const fn = httpsCallable<typeof payload, { id: string }>(functions, 'upsertFaculty');
  const res = await fn(payload);
  return res.data.id;
}

export async function upsertDepartmentRemote(payload: {
  id?: string;
  facultyId: string;
  name: string;
  active: boolean;
}): Promise<string> {
  const fn = httpsCallable<typeof payload, { id: string }>(
    functions,
    'upsertDepartment'
  );
  const res = await fn(payload);
  return res.data.id;
}

export async function upsertProgrammeRemote(payload: {
  id?: string;
  facultyId: string;
  departmentId: string;
  name: string;
  durationLevels: number;
  active: boolean;
}): Promise<string> {
  const fn = httpsCallable<typeof payload, { id: string }>(functions, 'upsertProgramme');
  const res = await fn(payload);
  return res.data.id;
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
  const fn = httpsCallable<typeof payload, { id: string }>(functions, 'upsertCourse');
  const res = await fn(payload);
  return res.data.id;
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
