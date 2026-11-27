import * as admin from 'firebase-admin';
import { FieldValue } from 'firebase-admin/firestore';
import { HttpsError, onCall } from 'firebase-functions/v2/https';

/**
 * Records a material download event and increments downloadCount atomically.
 */
export const recordMaterialDownload = onCall(async (request) => {
  if (!request.auth) {
    throw new HttpsError('unauthenticated', 'Authentication is required.');
  }
  if (request.auth.token.status !== 'active') {
    throw new HttpsError('permission-denied', 'Only active accounts can download materials.');
  }

  const materialId = String(request.data?.materialId ?? '').trim();
  if (!materialId) {
    throw new HttpsError('invalid-argument', 'materialId is required.');
  }

  const db = admin.firestore();
  const matRef = db.collection('materials').doc(materialId);
  const matSnap = await matRef.get();
  if (!matSnap.exists) {
    throw new HttpsError('not-found', 'Material not found.');
  }

  await db.runTransaction(async (tx) => {
    const dlRef = db.collection('downloads').doc();
    tx.set(dlRef, {
      materialId,
      userId: request.auth!.uid,
      createdAt: FieldValue.serverTimestamp(),
    });
    tx.update(matRef, {
      downloadCount: FieldValue.increment(1),
    });
  });

  return { ok: true };
});
