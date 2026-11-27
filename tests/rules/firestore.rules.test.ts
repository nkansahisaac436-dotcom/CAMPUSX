import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc, updateDoc } from 'firebase/firestore';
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
    await setDoc(doc(db, 'users', 'lecturer-active'), {
      role: 'lecturer',
      status: 'active',
      fullName: 'Dr. Mensah',
      email: 'mensah@pentecost.edu.gh',
      consentAccepted: true,
      consentAt: '2026-01-01T00:00:00Z',
    });
    await setDoc(doc(db, 'courses', 'course-assigned'), {
      code: 'ITC 401',
      normalizedCode: 'ITC401',
      title: 'Software Engineering',
      lecturerIds: ['lecturer-active'],
    });
    await setDoc(doc(db, 'courses', 'course-unassigned'), {
      code: 'ITC 405',
      normalizedCode: 'ITC405',
      title: 'Artificial Intelligence',
      lecturerIds: ['other-lecturer'],
    });
  });
});

describe('CampusSphere Firestore Security Rules (Sprint 1)', () => {
  test('blocks unauthenticated read of users and faculties', async () => {
    const anonDb = testEnv.unauthenticatedContext().firestore();
    await assertFails(getDoc(doc(anonDb, 'users', 'student-active')));
    await assertFails(getDoc(doc(anonDb, 'faculties', 'sci-tech')));
  });

  test('blocks self-registration as admin or pre-activated student', async () => {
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

  test('prevents user from escalating own role or status', async () => {
    const studentDb = testEnv
      .authenticatedContext('student-active', { role: 'student', status: 'active' })
      .firestore();

    await assertFails(
      updateDoc(doc(studentDb, 'users', 'student-active'), {
        role: 'admin',
      })
    );
  });

  test('blocks student and lecturer from editing academic structure', async () => {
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
      setDoc(doc(studentDb, 'faculties', 'f1'), { name: 'Sci', active: true })
    );
    await assertFails(
      setDoc(doc(lecturerDb, 'faculties', 'f1'), { name: 'Sci', active: true })
    );
    await assertSucceeds(
      setDoc(doc(adminDb, 'faculties', 'f1'), { name: 'Science & Technology', active: true })
    );
  });

  test('blocks student upload and lecturer upload to unassigned course', async () => {
    const studentDb = testEnv
      .authenticatedContext('student-active', { role: 'student', status: 'active' })
      .firestore();
    const lecturerDb = testEnv
      .authenticatedContext('lecturer-active', { role: 'lecturer', status: 'active' })
      .firestore();

    await assertFails(
      setDoc(doc(studentDb, 'materials', 'm1'), {
        courseId: 'course-assigned',
        type: 'notes',
        title: 'Hack',
        uploadedBy: 'student-active',
        status: 'published',
        fileSize: 1024,
      })
    );

    await assertFails(
      setDoc(doc(lecturerDb, 'materials', 'm2'), {
        courseId: 'course-unassigned',
        type: 'notes',
        title: 'Unassigned Upload',
        uploadedBy: 'lecturer-active',
        status: 'published',
        fileSize: 1024,
      })
    );

    await assertSucceeds(
      setDoc(doc(lecturerDb, 'materials', 'm3'), {
        courseId: 'course-assigned',
        type: 'notes',
        title: 'Week 1 Notes',
        uploadedBy: 'lecturer-active',
        status: 'published',
        fileSize: 1024,
      })
    );
  });
});
