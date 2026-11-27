import * as admin from 'firebase-admin';
import { FieldValue } from 'firebase-admin/firestore';
import { HttpsError, onCall } from 'firebase-functions/v2/https';

/**
 * Admin-only callable to approve, flag, hide, or remove uploaded materials with audit logs.
 */
export const moderateMaterial = onCall(async (request) => {
  if (!request.auth) {
    throw new HttpsError('unauthenticated', 'Authentication is required.');
  }
  if (
    request.auth.token.role !== 'admin' ||
    request.auth.token.status !== 'active'
  ) {
    throw new HttpsError('permission-denied', 'Only active admins can moderate uploads.');
  }

  const materialId = String(request.data?.materialId ?? '').trim();
  const decision = String(request.data?.decision ?? '').trim();

  if (!materialId || !['approve', 'reject', 'remove'].includes(decision)) {
    throw new HttpsError(
      'invalid-argument',
      'Valid materialId and decision (approve, reject, remove) are required.'
    );
  }

  const db = admin.firestore();
  const matRef = db.collection('materials').doc(materialId);
  const matSnap = await matRef.get();
  if (!matSnap.exists) {
    throw new HttpsError('not-found', 'Material not found.');
  }

  const matData = matSnap.data()!;
  const now = FieldValue.serverTimestamp();

  if (decision === 'approve') {
    await matRef.update({
      status: 'published',
      verified: true,
      moderatedAt: now,
      moderatedBy: request.auth.uid,
      updatedAt: now,
    });
  } else {
    await matRef.update({
      status: 'removed',
      verified: false,
      moderatedAt: now,
      moderatedBy: request.auth.uid,
      updatedAt: now,
    });
  }

  await db.collection('adminLogs').add({
    actorUid: request.auth.uid,
    action: decision === 'approve' ? 'approve_material' : 'remove_material',
    targetId: materialId,
    details: `${decision} material: ${matData.title}`,
    createdAt: now,
  });

  return { ok: true };
});
