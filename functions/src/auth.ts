import * as admin from 'firebase-admin';
import { FieldValue } from 'firebase-admin/firestore';
import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { onDocumentWritten } from 'firebase-functions/v2/firestore';

type AllowedRegistrationRole = 'student' | 'lecturer';
type UserRole = 'student' | 'lecturer' | 'admin';
type UserStatus = 'pending' | 'active' | 'suspended' | 'rejected';

function normalizeId(value: string): string {
  return value.trim().toUpperCase().replace(/\s+/g, '');
}

function makeLookupKey(value: string): string {
  return normalizeId(value).replace(/[^A-Z0-9_-]+/g, '_');
}

function normalizeEmail(value: string): string {
  return value.trim().toLowerCase();
}

function getDb() {
  return admin.firestore();
}

/**
 * Resolves a Student ID (e.g. PUIS/23210033) or Staff ID to the user's sign-in email.
 * Does not reveal role mismatch before password verification.
 */
export const resolveLoginIdentifier = onCall(async (request) => {
  const rawIdentifier = String(request.data?.identifier ?? '');
  const role = String(request.data?.role ?? '');

  if (!rawIdentifier.trim()) {
    throw new HttpsError('invalid-argument', 'Identifier is required.');
  }
  if (role === 'admin') {
    throw new HttpsError('invalid-argument', 'Admins must sign in with their Admin email.');
  }

  const normalized = normalizeId(rawIdentifier);
  const db = getDb();

  let snap = await db
    .collection('users')
    .where('studentId', '==', normalized)
    .limit(1)
    .get();

  if (snap.empty) {
    snap = await db
      .collection('users')
      .where('staffId', '==', normalized)
      .limit(1)
      .get();
  }

  if (snap.empty) {
    throw new HttpsError('not-found', 'Invalid credentials. Check your ID/email and password.');
  }

  const userData = snap.docs[0].data();
  if (!userData.email) {
    throw new HttpsError('failed-precondition', 'Account email is missing.');
  }

  return { email: String(userData.email) };
});

/**
 * Completes Student or Lecturer self-registration with Act 843 consent and pending status.
 * Admin self-registration is strictly forbidden.
 */
export const completeRegistration = onCall(async (request) => {
  if (!request.auth) {
    throw new HttpsError('unauthenticated', 'Authentication is required.');
  }

  const uid = request.auth.uid;
  const data = request.data ?? {};
  const role = data.role as AllowedRegistrationRole;

  if (role !== 'student' && role !== 'lecturer') {
    throw new HttpsError('permission-denied', 'Self-registration is restricted to students and lecturers.');
  }

  if (data.consentAccepted !== true) {
    throw new HttpsError(
      'failed-precondition',
      'Ghana Data Protection Act (Act 843) consent must be accepted.'
    );
  }

  const fullName = String(data.fullName ?? '').trim();
  const email = normalizeEmail(String(data.email ?? request.auth.token.email ?? ''));
  if (!fullName || !email) {
    throw new HttpsError('invalid-argument', 'Full name and email are required.');
  }

  const db = getDb();
  const userRef = db.collection('users').doc(uid);
  const existingUser = await userRef.get();
  if (existingUser.exists) {
    throw new HttpsError('already-exists', 'User profile already exists.');
  }

  const now = FieldValue.serverTimestamp();
  const profileDoc: Record<string, unknown> = {
    role,
    status: 'pending' as UserStatus,
    fullName,
    email,
    consentAccepted: true,
    consentAt: now,
    consentVersion: String(data.consentVersion ?? '2026.1'),
    createdAt: now,
    updatedAt: now,
  };

  if (role === 'student') {
    const studentId = normalizeId(String(data.studentId ?? ''));
    const level = Number(data.level);
    if (!studentId || ![100, 200, 300, 400].includes(level)) {
      throw new HttpsError('invalid-argument', 'Valid Student ID and level (100-400) are required.');
    }

    const dupStudent = await db
      .collection('users')
      .where('studentId', '==', studentId)
      .limit(1)
      .get();
    if (!dupStudent.empty) {
      throw new HttpsError('already-exists', 'This Student ID is already registered.');
    }

    profileDoc.studentId = studentId;
    profileDoc.level = level;
    if (data.programmeId) profileDoc.programmeId = String(data.programmeId);
    if (data.programmeName) profileDoc.programmeName = String(data.programmeName);
  } else {
    const staffId = normalizeId(String(data.staffId ?? ''));
    if (!staffId) {
      throw new HttpsError('invalid-argument', 'Staff ID is required.');
    }

    const dupStaff = await db
      .collection('users')
      .where('staffId', '==', staffId)
      .limit(1)
      .get();
    if (!dupStaff.empty) {
      throw new HttpsError('already-exists', 'This Staff ID is already registered.');
    }

    profileDoc.staffId = staffId;
    if (data.departmentNote) profileDoc.departmentNote = String(data.departmentNote);
  }

  await userRef.set(profileDoc);
  const idValue =
    role === 'student'
      ? String(profileDoc.studentId ?? '')
      : String(profileDoc.staffId ?? '');
  if (idValue) {
    await db.collection('loginLookup').doc(makeLookupKey(idValue)).set({
      uid,
      email,
      role,
    });
  }
  await admin.auth().setCustomUserClaims(uid, {
    role,
    status: 'pending',
  });

  return { ok: true };
});

/**
 * Keeps Firebase Auth custom claims synchronized whenever a users/{uid} document changes.
 */
export const syncUserClaims = onDocumentWritten('users/{uid}', async (event) => {
  const uid = event.params.uid;
  const afterData = event.data?.after.data();
  if (!afterData) return;

  const role = afterData.role as UserRole | undefined;
  const status = afterData.status as UserStatus | undefined;
  if (!role || !status) return;

  await admin.auth().setCustomUserClaims(uid, { role, status });
});

/**
 * Admin-only callable to approve, reject, suspend, or reactivate a user account with audit logging.
 */
export const setUserStatus = onCall(async (request) => {
  if (!request.auth) {
    throw new HttpsError('unauthenticated', 'Authentication is required.');
  }
  if (
    request.auth.token.role !== 'admin' ||
    request.auth.token.status !== 'active'
  ) {
    throw new HttpsError('permission-denied', 'Only active admins can change user status.');
  }

  const targetUid = String(request.data?.targetUid ?? '').trim();
  const nextStatus = String(request.data?.status ?? '') as UserStatus;
  if (!targetUid || !['active', 'rejected', 'suspended'].includes(nextStatus)) {
    throw new HttpsError('invalid-argument', 'Valid targetUid and status are required.');
  }

  const db = getDb();
  const targetRef = db.collection('users').doc(targetUid);
  const targetSnap = await targetRef.get();
  if (!targetSnap.exists) {
    throw new HttpsError('not-found', 'User account not found.');
  }

  const targetData = targetSnap.data()!;
  await targetRef.update({
    status: nextStatus,
    updatedAt: FieldValue.serverTimestamp(),
  });

  await admin.auth().setCustomUserClaims(targetUid, {
    role: targetData.role,
    status: nextStatus,
  });

  const actionMap: Record<string, string> = {
    active: targetData.status === 'suspended' ? 'reactivate_user' : 'approve_user',
    rejected: 'reject_user',
    suspended: 'suspend_user',
  };

  await db.collection('adminLogs').add({
    actorUid: request.auth.uid,
    action: actionMap[nextStatus],
    targetId: targetUid,
    details: `${targetData.role} (${targetData.email}) -> ${nextStatus}`,
    createdAt: FieldValue.serverTimestamp(),
  });

  return { ok: true };
});

/**
 * Records a user's Ghana Act 843 personal data deletion request.
 */
export const requestDataDeletion = onCall(async (request) => {
  if (!request.auth) {
    throw new HttpsError('unauthenticated', 'Authentication is required.');
  }

  const uid = request.auth.uid;
  const db = getDb();
  const now = FieldValue.serverTimestamp();

  await db.collection('users').doc(uid).update({
    deletionRequestedAt: now,
    updatedAt: now,
  });

  await db.collection('privacyRequests').doc(uid).set({
    uid,
    type: 'data_deletion',
    status: 'requested',
    requestedAt: now,
  });

  return { ok: true };
});
