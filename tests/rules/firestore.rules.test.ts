import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import { deleteDoc, doc, getDoc, setDoc, updateDoc } from 'firebase/firestore';
import * as fs from 'fs';
import * as path from 'path';

let testEnv: RulesTestEnvironment;

beforeAll(async () => {
  const rules = fs.readFileSync(path.resolve(__dirname, '../../firestore.rules'), 'utf8');
  testEnv = await initializeTestEnvironment({
    projectId: 'campussphere-rules-test',
    firestore: { rules },
  });
});

afterAll(async () => {
  await testEnv?.cleanup();
});

beforeEach(async () => {
  await testEnv.clearFirestore();
  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, 'users', 'student-active'), {
      role: 'student',
      status: 'active',
      fullName: 'Active Student',
      email: 'student@pentecost.edu.gh',
      consentAccepted: true,
      consentAt: '2026-01-01T00:00:00Z',
    });
    await setDoc(doc(db, 'users', 'student-pending'), {
      role: 'student',
      status: 'pending',
      fullName: 'Pending Student',
      email: 'pending@pentecost.edu.gh',
      consentAccepted: true,
      consentAt: '2026-01-01T00:00:00Z',
    });
    await setDoc(doc(db, 'users', 'lecturer-active'), {
      role: 'lecturer',
      status: 'active',
      fullName: 'Dr. Mensah',
      email: 'mensah@pentecost.edu.gh',
      consentAccepted: true,
      consentAt: '2026-01-01T00:00:00Z',
    });
    await setDoc(doc(db, 'users', 'other-lecturer'), {
      role: 'lecturer',
      status: 'active',
      fullName: 'Dr. Boateng',
      email: 'boateng@pentecost.edu.gh',
      consentAccepted: true,
      consentAt: '2026-01-01T00:00:00Z',
    });
    await setDoc(doc(db, 'faculties', 'sci-tech'), {
      name: 'Science & Technology',
      active: true,
    });
    await setDoc(doc(db, 'departments', 'dept-it'), {
      facultyId: 'sci-tech',
      name: 'Information Technology',
      active: true,
    });
    await setDoc(doc(db, 'programmes', 'prog-bsc-it'), {
      facultyId: 'sci-tech',
      departmentId: 'dept-it',
      name: 'BSc Information Technology',
      durationLevels: 4,
      active: true,
      createdBy: 'lecturer-active',
      createdByRole: 'lecturer',
    });
    await setDoc(doc(db, 'courses', 'course-assigned'), {
      facultyId: 'sci-tech',
      departmentId: 'dept-it',
      programmeId: 'prog-bsc-it',
      code: 'ITC 401',
      normalizedCode: 'ITC401',
      title: 'Software Engineering',
      level: 400,
      semester: 1,
      lecturerIds: ['lecturer-active'],
      active: true,
      createdBy: 'admin-uid',
      createdByRole: 'admin',
    });
    await setDoc(doc(db, 'courseKeys', 'prog-bsc-it_ITC401'), {
      programmeId: 'prog-bsc-it',
      normalizedCode: 'ITC401',
    });
    await setDoc(doc(db, 'courses', 'course-unassigned'), {
      facultyId: 'sci-tech',
      departmentId: 'dept-it',
      programmeId: 'prog-bsc-it',
      code: 'ITC 405',
      normalizedCode: 'ITC405',
      title: 'Artificial Intelligence',
      level: 400,
      semester: 1,
      lecturerIds: ['other-lecturer'],
      active: true,
      createdBy: 'other-lecturer',
      createdByRole: 'lecturer',
    });
    await setDoc(doc(db, 'materials', 'mat-published'), {
      courseId: 'course-assigned',
      type: 'notes',
      title: 'Week 1 Notes',
      uploadedBy: 'lecturer-active',
      status: 'published',
      fileSize: 2048,
    });
    await setDoc(doc(db, 'materials', 'mat-hidden'), {
      courseId: 'course-assigned',
      type: 'notes',
      title: 'Draft Notes',
      uploadedBy: 'lecturer-active',
      status: 'hidden',
      fileSize: 1024,
    });
  });
});

describe('CampusSphere Firestore Security Rules', () => {
  test('blocks unauthenticated, pending, and suspended users from reading structure or materials', async () => {
    const anonDb = testEnv.unauthenticatedContext().firestore();
    const pendingDb = testEnv
      .authenticatedContext('student-pending', { role: 'student', status: 'pending' })
      .firestore();
    const suspendedDb = testEnv
      .authenticatedContext('student-suspended', { role: 'student', status: 'suspended' })
      .firestore();
    const activeDb = testEnv
      .authenticatedContext('student-active', { role: 'student', status: 'active' })
      .firestore();

    await assertFails(getDoc(doc(anonDb, 'faculties', 'sci-tech')));
    await assertFails(getDoc(doc(pendingDb, 'faculties', 'sci-tech')));
    await assertFails(getDoc(doc(pendingDb, 'materials', 'mat-published')));
    await assertFails(getDoc(doc(suspendedDb, 'materials', 'mat-published')));

    await assertSucceeds(getDoc(doc(activeDb, 'faculties', 'sci-tech')));
    await assertSucceeds(getDoc(doc(activeDb, 'materials', 'mat-published')));
    await assertFails(getDoc(doc(activeDb, 'materials', 'mat-hidden')));
  });

  test('blocks self-registration as admin, pre-activated account, or missing Act 843 consent', async () => {
    const newUserDb = testEnv
      .authenticatedContext('new-uid', { role: 'student', status: 'pending' })
      .firestore();

    await assertFails(
      setDoc(doc(newUserDb, 'users', 'new-uid'), {
        role: 'admin',
        status: 'active',
        fullName: 'Fake Admin',
        email: 'fake@pentecost.edu.gh',
        consentAccepted: true,
      })
    );

    await assertFails(
      setDoc(doc(newUserDb, 'users', 'new-uid'), {
        role: 'student',
        status: 'active',
        fullName: 'Self Activated',
        email: 's@pentecost.edu.gh',
        consentAccepted: true,
      })
    );

    await assertFails(
      setDoc(doc(newUserDb, 'users', 'new-uid'), {
        role: 'student',
        status: 'pending',
        fullName: 'No Consent',
        email: 'noconsent@pentecost.edu.gh',
        consentAccepted: false,
      })
    );

    await assertSucceeds(
      setDoc(doc(newUserDb, 'users', 'new-uid'), {
        role: 'student',
        status: 'pending',
        fullName: 'Valid Pending Student',
        email: 'valid@pentecost.edu.gh',
        consentAccepted: true,
      })
    );
  });

  test('prevents users from escalating role/status or altering consent timestamps', async () => {
    const studentDb = testEnv
      .authenticatedContext('student-active', { role: 'student', status: 'active' })
      .firestore();

    await assertFails(
      updateDoc(doc(studentDb, 'users', 'student-active'), { role: 'admin' })
    );
    await assertFails(
      updateDoc(doc(studentDb, 'users', 'student-active'), { status: 'suspended' })
    );
    await assertFails(
      updateDoc(doc(studentDb, 'users', 'student-active'), {
        consentAt: '2025-01-01T00:00:00Z',
      })
    );
  });

  test('lecturer trying to create or edit a faculty or department must fail', async () => {
    const lecturerDb = testEnv
      .authenticatedContext('lecturer-active', { role: 'lecturer', status: 'active' })
      .firestore();
    const adminDb = testEnv
      .authenticatedContext('admin-uid', { role: 'admin', status: 'active' })
      .firestore();

    await assertFails(
      setDoc(doc(lecturerDb, 'faculties', 'fac-new'), {
        name: 'Invented Faculty',
        active: true,
      })
    );
    await assertFails(
      updateDoc(doc(lecturerDb, 'faculties', 'sci-tech'), { name: 'Renamed' })
    );
    await assertFails(
      setDoc(doc(lecturerDb, 'departments', 'dept-new'), {
        facultyId: 'sci-tech',
        name: 'Invented Dept',
        active: true,
      })
    );
    await assertSucceeds(
      setDoc(doc(adminDb, 'departments', 'dept-cs'), {
        facultyId: 'sci-tech',
        name: 'Computer Science',
        active: true,
      })
    );
  });

  test('student trying to create anything in structure must fail', async () => {
    const studentDb = testEnv
      .authenticatedContext('student-active', { role: 'student', status: 'active' })
      .firestore();

    await assertFails(
      setDoc(doc(studentDb, 'faculties', 'f1'), { name: 'Fake', active: true })
    );
    await assertFails(
      setDoc(doc(studentDb, 'departments', 'd1'), {
        facultyId: 'sci-tech',
        name: 'Fake',
        active: true,
      })
    );
    await assertFails(
      setDoc(doc(studentDb, 'programmes', 'p1'), {
        facultyId: 'sci-tech',
        departmentId: 'dept-it',
        name: 'Fake Prog',
        durationLevels: 4,
        active: true,
        createdBy: 'student-active',
        createdByRole: 'student',
      })
    );
    await assertFails(
      setDoc(doc(studentDb, 'courses', 'c1'), {
        facultyId: 'sci-tech',
        departmentId: 'dept-it',
        programmeId: 'prog-bsc-it',
        code: 'HACK 101',
        title: 'Hack',
        level: 100,
        semester: 1,
        lecturerIds: [],
        active: true,
        createdBy: 'student-active',
        createdByRole: 'student',
      })
    );
  });

  test('lecturer can create programmes/courses under valid parents and edit own, but cannot delete or archive', async () => {
    const lecturerDb = testEnv
      .authenticatedContext('lecturer-active', { role: 'lecturer', status: 'active' })
      .firestore();
    const otherLecturerDb = testEnv
      .authenticatedContext('other-lecturer', { role: 'lecturer', status: 'active' })
      .firestore();
    const adminDb = testEnv
      .authenticatedContext('admin-uid', { role: 'admin', status: 'active' })
      .firestore();

    // Lecturer trying to delete or archive a programme must fail
    await assertFails(deleteDoc(doc(lecturerDb, 'programmes', 'prog-bsc-it')));
    await assertFails(
      updateDoc(doc(lecturerDb, 'programmes', 'prog-bsc-it'), { active: false })
    );

    // Other lecturer cannot edit someone else's programme
    await assertFails(
      updateDoc(doc(otherLecturerDb, 'programmes', 'prog-bsc-it'), {
        name: 'Hijacked',
      })
    );

    // Creator lecturer can rename own programme while keeping active/ownership intact
    await assertSucceeds(
      updateDoc(doc(lecturerDb, 'programmes', 'prog-bsc-it'), {
        name: 'BSc Information Tech',
      })
    );

    // Invalid parent ID or invalid course level/semester must fail
    await assertFails(
      setDoc(doc(lecturerDb, 'courses', 'c-bad-level'), {
        facultyId: 'sci-tech',
        departmentId: 'dept-it',
        programmeId: 'prog-bsc-it',
        code: 'ITC 999',
        title: 'Invalid Level',
        level: 500,
        semester: 1,
        lecturerIds: ['lecturer-active'],
        active: true,
        createdBy: 'lecturer-active',
        createdByRole: 'lecturer',
      })
    );
    await assertFails(
      setDoc(doc(lecturerDb, 'courses', 'c-bad-parent'), {
        facultyId: 'sci-tech',
        departmentId: 'dept-it',
        programmeId: 'missing-prog',
        code: 'ITC 102',
        title: 'Missing Parent',
        level: 100,
        semester: 1,
        lecturerIds: ['lecturer-active'],
        active: true,
        createdBy: 'lecturer-active',
        createdByRole: 'lecturer',
      })
    );

    // Valid lecturer course creation succeeds when auto-assigned
    await assertSucceeds(
      setDoc(doc(lecturerDb, 'courses', 'c-valid-lec'), {
        facultyId: 'sci-tech',
        departmentId: 'dept-it',
        programmeId: 'prog-bsc-it',
        code: 'ITC 210',
        title: 'Web Engineering',
        level: 200,
        semester: 1,
        lecturerIds: ['lecturer-active'],
        active: true,
        createdBy: 'lecturer-active',
        createdByRole: 'lecturer',
      })
    );

    // Admin can archive and delete
    await assertSucceeds(
      updateDoc(doc(adminDb, 'programmes', 'prog-bsc-it'), { active: false })
    );
    await assertSucceeds(deleteDoc(doc(adminDb, 'programmes', 'prog-bsc-it')));
  });

  test('duplicate course code lock document must fail', async () => {
    const lecturerDb = testEnv
      .authenticatedContext('lecturer-active', { role: 'lecturer', status: 'active' })
      .firestore();

    await assertFails(
      setDoc(doc(lecturerDb, 'courseKeys', 'prog-bsc-it_ITC401'), {
        programmeId: 'prog-bsc-it',
        normalizedCode: 'ITC401',
      })
    );

    await assertSucceeds(
      setDoc(doc(lecturerDb, 'courseKeys', 'prog-bsc-it_ITC210'), {
        programmeId: 'prog-bsc-it',
        normalizedCode: 'ITC210',
      })
    );
  });

  test('enforces material upload ownership, course assignment, and size bounds', async () => {
    const studentDb = testEnv
      .authenticatedContext('student-active', { role: 'student', status: 'active' })
      .firestore();
    const lecturerDb = testEnv
      .authenticatedContext('lecturer-active', { role: 'lecturer', status: 'active' })
      .firestore();
    const otherLecturerDb = testEnv
      .authenticatedContext('other-lecturer', { role: 'lecturer', status: 'active' })
      .firestore();

    await assertFails(
      setDoc(doc(studentDb, 'materials', 'm1'), {
        courseId: 'course-assigned',
        type: 'notes',
        title: 'Student Hack',
        uploadedBy: 'student-active',
        status: 'published',
        fileSize: 1024,
      })
    );

    await assertFails(
      setDoc(doc(lecturerDb, 'materials', 'm2'), {
        courseId: 'course-unassigned',
        type: 'notes',
        title: 'Unassigned Course',
        uploadedBy: 'lecturer-active',
        status: 'published',
        fileSize: 1024,
      })
    );

    await assertFails(
      setDoc(doc(lecturerDb, 'materials', 'm-too-big'), {
        courseId: 'course-assigned',
        type: 'notes',
        title: 'Huge File',
        uploadedBy: 'lecturer-active',
        status: 'published',
        fileSize: 60000000,
      })
    );

    await assertFails(deleteDoc(doc(otherLecturerDb, 'materials', 'mat-published')));
    await assertSucceeds(deleteDoc(doc(lecturerDb, 'materials', 'mat-published')));
  });

  test('blocks direct client writes to aiIndex and adminLogs', async () => {
    const adminDb = testEnv
      .authenticatedContext('admin-uid', { role: 'admin', status: 'active' })
      .firestore();
    const studentDb = testEnv
      .authenticatedContext('student-active', { role: 'student', status: 'active' })
      .firestore();

    await assertFails(setDoc(doc(studentDb, 'aiIndex', 'mat-published'), { chunks: [] }));
    await assertFails(setDoc(doc(adminDb, 'adminLogs', 'log1'), { action: 'fake' }));
    await assertSucceeds(getDoc(doc(adminDb, 'adminLogs', 'log1')));
    await assertFails(getDoc(doc(studentDb, 'adminLogs', 'log1')));
  });
});
