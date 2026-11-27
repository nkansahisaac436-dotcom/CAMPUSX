import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import { doc, setDoc } from 'firebase/firestore';
import { getBytes, ref, uploadBytes } from 'firebase/storage';
import * as fs from 'fs';
import * as path from 'path';

let testEnv: RulesTestEnvironment;

beforeAll(async () => {
  const firestoreRules = fs.readFileSync(
    path.resolve(__dirname, '../../firestore.rules'),
    'utf8'
  );
  const storageRules = fs.readFileSync(
    path.resolve(__dirname, '../../storage.rules'),
    'utf8'
  );
  testEnv = await initializeTestEnvironment({
    projectId: 'campussphere-storage-test',
    firestore: { rules: firestoreRules },
    storage: { rules: storageRules },
  });
});

afterAll(async () => {
  await testEnv?.cleanup();
});

beforeEach(async () => {
  await testEnv.clearFirestore();
  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), 'courses', 'course-assigned'), {
      lecturerIds: ['lecturer-active'],
    });
  });
});

describe('CampusSphere Storage Security Rules (Sprint 1)', () => {
  test('blocks pending users from reading materials and allows active users', async () => {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      await uploadBytes(
        ref(ctx.storage(), 'materials/course-assigned/week1.pdf'),
        new Uint8Array([1, 2, 3]),
        { contentType: 'application/pdf' }
      );
    });

    const pendingStorage = testEnv
      .authenticatedContext('pending-student', { role: 'student', status: 'pending' })
      .storage();
    const activeStorage = testEnv
      .authenticatedContext('active-student', { role: 'student', status: 'active' })
      .storage();

    await assertFails(getBytes(ref(pendingStorage, 'materials/course-assigned/week1.pdf')));
    await assertSucceeds(getBytes(ref(activeStorage, 'materials/course-assigned/week1.pdf')));
  });

  test('blocks student uploads and invalid mime types', async () => {
    const studentStorage = testEnv
      .authenticatedContext('active-student', { role: 'student', status: 'active' })
      .storage();
    const lecturerStorage = testEnv
      .authenticatedContext('lecturer-active', { role: 'lecturer', status: 'active' })
      .storage();

    await assertFails(
      uploadBytes(
        ref(studentStorage, 'materials/course-assigned/hack.pdf'),
        new Uint8Array([1, 2, 3]),
        { contentType: 'application/pdf' }
      )
    );

    await assertFails(
      uploadBytes(
        ref(lecturerStorage, 'materials/course-assigned/script.exe'),
        new Uint8Array([1, 2, 3]),
        { contentType: 'application/octet-stream' }
      )
    );

    await assertSucceeds(
      uploadBytes(
        ref(lecturerStorage, 'materials/course-assigned/lecture1.pdf'),
        new Uint8Array([1, 2, 3]),
        { contentType: 'application/pdf' }
      )
    );
  });
});
