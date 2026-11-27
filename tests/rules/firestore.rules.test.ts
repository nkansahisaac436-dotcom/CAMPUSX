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
    await setDoc(doc(db, 'courses', 'course-assigned'), {
      code: 'ITC 401',
      normalizedCode: 'ITC401',
      title: 'Software Engineering',
      lecturerIds: ['lecturer-active'],
      active: true,
    });
    await setDoc(doc(db, 'courses', 'course-unassigned'), {
      code: 'ITC 405',
      normalizedCode: 'ITC405',
      title: 'Artificial Intelligence',
      lecturerIds: ['other-lecturer'],
      active: true,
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

  test('blocks student and lecturer from editing faculties, departments, programmes, or courses', async () => {
    const studentDb = testEnv
      .authenticatedContext('student-active', { role: 'student', status: 'active' })
      .firestore();
    const lecturerDb = testEnv
      .authenticatedContext('lecturer-active', { role: 'lecturer', status: 'active' })
      .firestore();
    const adminDb = testEnv
      .authenticatedContext('admin-uid', { role: 'admin', status: 'active' })
      .firestore();

    await assertFails(
      setDoc(doc(studentDb, 'courses', 'c1'), { code: 'HACK 101' })
    );
    await assertFails(
      setDoc(doc(lecturerDb, 'departments', 'd1'), { name: 'IT' })
    );
    await assertSucceeds(
      setDoc(doc(adminDb, 'departments', 'd1'), {
        facultyId: 'sci-tech',
        name: 'Information Technology',
        active: true,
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
