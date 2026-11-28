import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  where,
} from 'firebase/firestore';
import { db } from '@/config/firebase';
import {
  getStructureCache,
  mergeStructureCache,
} from '@/services/offlineService';
import {
  AcademicLevel,
  Course,
  Department,
  Faculty,
  Material,
  Programme,
  SemesterNumber,
} from '@/types/models';

export async function fetchFaculties(includeInactive = false): Promise<Faculty[]> {
  try {
    const q = includeInactive
      ? collection(db, 'faculties')
      : query(collection(db, 'faculties'), where('active', '==', true));
    const snap = await getDocs(q);
    const rows = snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<Faculty, 'id'>) }))
      .sort((a, b) => a.name.localeCompare(b.name));
    if (!includeInactive) {
      await mergeStructureCache({ faculties: rows });
    }
    return rows;
  } catch {
    const cached = await getStructureCache();
    return cached.faculties;
  }
}

export async function fetchDepartments(
  facultyId?: string,
  includeInactive = false
): Promise<Department[]> {
  try {
    const [deptSnap, facSnap] = await Promise.all([
      getDocs(collection(db, 'departments')),
      includeInactive ? Promise.resolve(null) : getDocs(collection(db, 'faculties')),
    ]);
    const activeFacultyIds = facSnap
      ? new Set(facSnap.docs.filter((f) => f.data().active !== false).map((f) => f.id))
      : null;

    let rows = deptSnap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<Department, 'id'>),
    }));
    if (!includeInactive) {
      rows = rows.filter(
        (d) =>
          d.active !== false &&
          (!activeFacultyIds || activeFacultyIds.has(d.facultyId))
      );
      await mergeStructureCache({ departments: rows });
    }
    if (facultyId) {
      rows = rows.filter((d) => d.facultyId === facultyId);
    }
    return rows.sort((a, b) => a.name.localeCompare(b.name));
  } catch {
    const cached = await getStructureCache();
    return facultyId
      ? cached.departments.filter((d) => d.facultyId === facultyId)
      : cached.departments;
  }
}

export async function fetchProgrammes(
  departmentId?: string,
  includeInactive = false
): Promise<Programme[]> {
  try {
    const [progSnap, deptSnap, facSnap] = await Promise.all([
      getDocs(collection(db, 'programmes')),
      includeInactive ? Promise.resolve(null) : getDocs(collection(db, 'departments')),
      includeInactive ? Promise.resolve(null) : getDocs(collection(db, 'faculties')),
    ]);

    const activeFacIds = facSnap
      ? new Set(facSnap.docs.filter((f) => f.data().active !== false).map((f) => f.id))
      : null;
    const activeDeptIds = deptSnap
      ? new Set(
          deptSnap.docs
            .filter(
              (d) =>
                d.data().active !== false &&
                (!activeFacIds || activeFacIds.has(String(d.data().facultyId)))
            )
            .map((d) => d.id)
        )
      : null;

    let rows = progSnap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<Programme, 'id'>),
    }));
    if (!includeInactive) {
      rows = rows.filter(
        (p) =>
          p.active !== false &&
          (!activeDeptIds || activeDeptIds.has(p.departmentId))
      );
      await mergeStructureCache({ programmes: rows });
    }
    if (departmentId) {
      rows = rows.filter((p) => p.departmentId === departmentId);
    }
    return rows.sort((a, b) => a.name.localeCompare(b.name));
  } catch {
    const cached = await getStructureCache();
    return departmentId
      ? cached.programmes.filter((p) => p.departmentId === departmentId)
      : cached.programmes;
  }
}

export async function fetchCourses(filters?: {
  programmeId?: string;
  level?: AcademicLevel;
  semester?: SemesterNumber;
  lecturerUid?: string;
  includeInactive?: boolean;
}): Promise<Course[]> {
  try {
    const [courseSnap, progSnap, deptSnap, facSnap] = await Promise.all([
      getDocs(collection(db, 'courses')),
      filters?.includeInactive ? Promise.resolve(null) : getDocs(collection(db, 'programmes')),
      filters?.includeInactive ? Promise.resolve(null) : getDocs(collection(db, 'departments')),
      filters?.includeInactive ? Promise.resolve(null) : getDocs(collection(db, 'faculties')),
    ]);

    const activeFacIds = facSnap
      ? new Set(facSnap.docs.filter((f) => f.data().active !== false).map((f) => f.id))
      : null;
    const activeDeptIds = deptSnap
      ? new Set(
          deptSnap.docs
            .filter(
              (d) =>
                d.data().active !== false &&
                (!activeFacIds || activeFacIds.has(String(d.data().facultyId)))
            )
            .map((d) => d.id)
        )
      : null;
    const activeProgIds = progSnap
      ? new Set(
          progSnap.docs
            .filter(
              (p) =>
                p.data().active !== false &&
                (!activeDeptIds || activeDeptIds.has(String(p.data().departmentId)))
            )
            .map((p) => p.id)
        )
      : null;

    let rows = courseSnap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<Course, 'id'>),
    }));
    if (!filters?.includeInactive) {
      rows = rows.filter(
        (c) =>
          c.active !== false &&
          (!activeProgIds || activeProgIds.has(c.programmeId))
      );
      await mergeStructureCache({ courses: rows });
    }
    if (filters?.programmeId) {
      rows = rows.filter((c) => c.programmeId === filters.programmeId);
    }
    if (filters?.level) {
      rows = rows.filter((c) => c.level === filters.level);
    }
    if (filters?.semester) {
      rows = rows.filter((c) => c.semester === filters.semester);
    }
    if (filters?.lecturerUid) {
      rows = rows.filter((c) => c.lecturerIds?.includes(filters.lecturerUid!));
    }
    return rows.sort((a, b) => a.code.localeCompare(b.code));
  } catch {
    const cached = await getStructureCache();
    let rows = cached.courses;
    if (filters?.programmeId) {
      rows = rows.filter((c) => c.programmeId === filters.programmeId);
    }
    if (filters?.level) {
      rows = rows.filter((c) => c.level === filters.level);
    }
    if (filters?.semester) {
      rows = rows.filter((c) => c.semester === filters.semester);
    }
    if (filters?.lecturerUid) {
      rows = rows.filter((c) => c.lecturerIds?.includes(filters.lecturerUid!));
    }
    return rows.sort((a, b) => a.code.localeCompare(b.code));
  }
}

export async function fetchCourseById(courseId: string): Promise<Course | null> {
  try {
    const snap = await getDoc(doc(db, 'courses', courseId));
    if (snap.exists()) {
      return { id: snap.id, ...(snap.data() as Omit<Course, 'id'>) };
    }
  } catch {
    // Fallback to offline cache
  }
  const cached = await getStructureCache();
  return cached.courses.find((c) => c.id === courseId) ?? null;
}

export async function fetchCourseMaterials(
  courseId: string,
  includeHiddenForLecturer = false
): Promise<Material[]> {
  try {
    const q = includeHiddenForLecturer
      ? query(collection(db, 'materials'), where('courseId', '==', courseId))
      : query(
          collection(db, 'materials'),
          where('courseId', '==', courseId),
          where('status', '==', 'published')
        );
    const snap = await getDocs(q);
    const rows = snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<Material, 'id'>) }))
      .filter((m) => m.status !== 'removed')
      .sort((a, b) => (b.year ?? 0) - (a.year ?? 0) || a.title.localeCompare(b.title));

    if (!includeHiddenForLecturer) {
      await mergeStructureCache({ materialsByCourse: { [courseId]: rows } });
    }
    return rows;
  } catch {
    const cached = await getStructureCache();
    return cached.materialsByCourse[courseId] ?? [];
  }
}

export async function fetchMaterialById(materialId: string): Promise<Material | null> {
  try {
    const snap = await getDoc(doc(db, 'materials', materialId));
    if (snap.exists()) {
      return { id: snap.id, ...(snap.data() as Omit<Material, 'id'>) };
    }
  } catch {
    // Fallback to offline structure cache
  }
  const cached = await getStructureCache();
  for (const list of Object.values(cached.materialsByCourse)) {
    const match = list.find((m) => m.id === materialId);
    if (match) return match;
  }
  return null;
}
