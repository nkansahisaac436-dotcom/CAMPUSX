import * as admin from 'firebase-admin';

if (admin.apps.length === 0) {
  admin.initializeApp();
}

export {
  completeRegistration,
  requestDataDeletion,
  resolveLoginIdentifier,
  setUserStatus,
  syncUserClaims,
} from './auth';

export {
  upsertCourse,
  upsertDepartment,
  upsertFaculty,
  upsertProgramme,
} from './structure';

export {
  checkDuplicateMaterial,
  publishMaterial,
  updateMaterialStatus,
} from './materials';

export { recordMaterialDownload } from './downloads';
