import * as admin from 'firebase-admin';
import { FieldValue } from 'firebase-admin/firestore';

/**
 * Manually provisions an active Admin account (no self-registration exists in the app).
 * Usage:
 *   ADMIN_EMAIL=admin@pentecost.edu.gh ADMIN_PASSWORD=StrongPassword123 ADMIN_NAME="PU Registrar Admin" npm run create-admin
 */
async function main() {
  if (admin.apps.length === 0) {
    admin.initializeApp();
  }

  const email = (process.env.ADMIN_EMAIL || '').trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD || '';
  const fullName = (process.env.ADMIN_NAME || 'University Administrator').trim();

  if (!email || password.length < 8) {
    throw new Error(
      'Provide ADMIN_EMAIL and ADMIN_PASSWORD (min 8 chars) via environment variables.'
    );
  }

  let userRecord: admin.auth.UserRecord;
  try {
    userRecord = await admin.auth().getUserByEmail(email);
    await admin.auth().updateUser(userRecord.uid, {
      password,
      displayName: fullName,
    });
  } catch {
    userRecord = await admin.auth().createUser({
      email,
      password,
      displayName: fullName,
    });
  }

  await admin.auth().setCustomUserClaims(userRecord.uid, {
    role: 'admin',
    status: 'active',
  });

  const now = FieldValue.serverTimestamp();
  await admin.firestore().collection('users').doc(userRecord.uid).set(
    {
      role: 'admin',
      status: 'active',
      fullName,
      email,
      consentAccepted: true,
      consentAt: now,
      consentVersion: '2026.1',
      createdAt: now,
      updatedAt: now,
    },
    { merge: true }
  );

  console.log(`Admin account ready: ${email} (uid: ${userRecord.uid})`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
