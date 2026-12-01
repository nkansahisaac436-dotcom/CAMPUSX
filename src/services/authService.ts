import {
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut as firebaseSignOut,
  updateProfile,
} from 'firebase/auth';
import { doc, getDoc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';
import { auth, db, functions } from '@/config/firebase';
import { AcademicLevel, UserProfile, UserRole } from '@/types/models';
import {
  isValidEmail,
  normalizeEmail,
  normalizeIdentifier,
} from '@/utils/normalize';

export interface LoginInput {
  identifier: string;
  password: string;
  selectedRole: UserRole;
}

export interface RegisterStudentInput {
  fullName: string;
  studentId: string;
  email: string;
  programmeId?: string;
  programmeName?: string;
  level: AcademicLevel;
  password: string;
  consentAccepted: boolean;
}

export interface RegisterLecturerInput {
  fullName: string;
  staffId: string;
  email: string;
  departmentNote?: string;
  password: string;
  consentAccepted: boolean;
}

interface ResolveLoginResponse {
  email: string;
}

interface CompleteRegistrationPayload {
  role: 'student' | 'lecturer';
  fullName: string;
  email: string;
  studentId?: string;
  staffId?: string;
  programmeId?: string;
  programmeName?: string;
  departmentNote?: string;
  level?: AcademicLevel;
  consentAccepted: boolean;
  consentVersion: string;
}

function makeLookupKey(identifier: string): string {
  return normalizeIdentifier(identifier).replace(/[^A-Z0-9_-]+/g, '_');
}

function isFunctionUnavailable(err: unknown): boolean {
  const code = (err as { code?: string })?.code ?? '';
  return (
    code === 'functions/not-found' ||
    code === 'functions/unavailable' ||
    code === 'functions/internal' ||
    code === 'functions/unknown' ||
    code === 'functions/deadline-exceeded'
  );
}

function mapFirebaseAuthError(err: unknown): string {
  const code = (err as { code?: string })?.code ?? '';
  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Invalid credentials. Check your ID/email and password.';
    case 'auth/too-many-requests':
      return 'Too many failed attempts. Please wait a moment and try again.';
    case 'auth/email-already-in-use':
      return 'An account with this email already exists.';
    case 'auth/weak-password':
      return 'Password must be at least 8 characters.';
    case 'auth/network-request-failed':
      return 'Network error. Check your internet connection and try again.';
    default:
      if (err instanceof Error && err.message) {
        return err.message;
      }
      return 'Something went wrong. Please try again.';
  }
}

export async function loginWithRole({
  identifier,
  password,
  selectedRole,
}: LoginInput): Promise<UserProfile> {
  const trimmed = identifier.trim();
  if (!trimmed || !password) {
    throw new Error('Please enter your credentials and password.');
  }

  let emailToUse: string;
  if (trimmed.includes('@')) {
    if (!isValidEmail(trimmed)) {
      throw new Error('Enter a valid email address.');
    }
    emailToUse = normalizeEmail(trimmed);
  } else {
    if (selectedRole === 'admin') {
      throw new Error('Enter your Admin email address.');
    }

    const lookupSnap = await getDoc(
      doc(db, 'loginLookup', makeLookupKey(trimmed))
    );
    if (lookupSnap.exists() && lookupSnap.data()?.email) {
      emailToUse = String(lookupSnap.data().email);
    } else {
      const resolveFn = httpsCallable<
        { identifier: string; role: UserRole },
        ResolveLoginResponse
      >(functions, 'resolveLoginIdentifier');

      try {
        const result = await resolveFn({
          identifier: normalizeIdentifier(trimmed),
          role: selectedRole,
        });
        emailToUse = result.data.email;
      } catch (err) {
        if (!isFunctionUnavailable(err)) {
          throw new Error(mapFirebaseAuthError(err));
        }
        throw new Error(
          'No account found for this ID. Check your ID or sign in with your email address.'
        );
      }
    }
  }

  let credential;
  try {
    credential = await signInWithEmailAndPassword(auth, emailToUse, password);
  } catch (err) {
    throw new Error(mapFirebaseAuthError(err));
  }

  const tokenResult = await credential.user.getIdTokenResult(true);
  const userSnap = await getDoc(doc(db, 'users', credential.user.uid));

  if (!userSnap.exists()) {
    await firebaseSignOut(auth);
    throw new Error('Account profile not found. Contact university administration.');
  }

  const profile = { uid: userSnap.id, ...userSnap.data() } as UserProfile;
  const authoritativeRole =
    (tokenResult.claims.role as UserRole | undefined) ?? profile.role;

  if (authoritativeRole !== selectedRole) {
    await firebaseSignOut(auth);
    throw new Error(`This account is not registered as a ${selectedRole}.`);
  }

  return profile;
}

export async function registerStudentAccount(
  input: RegisterStudentInput
): Promise<void> {
  if (!input.consentAccepted) {
    throw new Error(
      'You must accept the Ghana Data Protection Act (Act 843) notice to continue.'
    );
  }
  const email = normalizeEmail(input.email);
  const studentId = normalizeIdentifier(input.studentId);
  const fullName = input.fullName.trim();

  if (!fullName || !studentId || !isValidEmail(email)) {
    throw new Error('Please complete all required fields accurately.');
  }
  if (input.password.length < 8) {
    throw new Error('Password must be at least 8 characters.');
  }

  let createdUid: string | null = null;
  let profilePersisted = false;
  try {
    const cred = await createUserWithEmailAndPassword(auth, email, input.password);
    createdUid = cred.user.uid;
    try {
      await updateProfile(cred.user, { displayName: fullName });
    } catch {
      // Non-fatal if displayName update fails transiently
    }

    const payload: CompleteRegistrationPayload = {
      role: 'student',
      fullName,
      email,
      studentId,
      programmeId: input.programmeId?.trim() || '',
      programmeName: input.programmeName?.trim() || '',
      level: input.level,
      consentAccepted: true,
      consentVersion: '2026.1',
    };

    try {
      const completeFn = httpsCallable<CompleteRegistrationPayload, { ok: boolean }>(
        functions,
        'completeRegistration'
      );
      await completeFn(payload);
      profilePersisted = true;
    } catch (fnErr) {
      if (!isFunctionUnavailable(fnErr)) throw fnErr;
      const now = serverTimestamp();
      await setDoc(doc(db, 'users', cred.user.uid), {
        ...payload,
        status: 'pending',
        consentAt: now,
        createdAt: now,
        updatedAt: now,
      });
      await setDoc(doc(db, 'loginLookup', makeLookupKey(studentId)), {
        uid: cred.user.uid,
        email,
        role: 'student',
      });
      profilePersisted = true;
    }

    try {
      await cred.user.getIdToken(true);
    } catch {
      // Never delete a persisted account if token refresh fails transiently
    }
  } catch (err) {
    if (!profilePersisted && createdUid && auth.currentUser?.uid === createdUid) {
      try {
        await auth.currentUser.delete();
      } catch {
        await firebaseSignOut(auth);
      }
    }
    throw new Error(mapFirebaseAuthError(err));
  }
}

export async function registerLecturerAccount(
  input: RegisterLecturerInput
): Promise<void> {
  if (!input.consentAccepted) {
    throw new Error(
      'You must accept the Ghana Data Protection Act (Act 843) notice to continue.'
    );
  }
  const email = normalizeEmail(input.email);
  const staffId = normalizeIdentifier(input.staffId);
  const fullName = input.fullName.trim();

  if (!fullName || !staffId || !isValidEmail(email)) {
    throw new Error('Please complete all required fields accurately.');
  }
  if (input.password.length < 8) {
    throw new Error('Password must be at least 8 characters.');
  }

  let createdUid: string | null = null;
  let profilePersisted = false;
  try {
    const cred = await createUserWithEmailAndPassword(auth, email, input.password);
    createdUid = cred.user.uid;
    try {
      await updateProfile(cred.user, { displayName: fullName });
    } catch {
      // Non-fatal if displayName update fails transiently
    }

    const payload: CompleteRegistrationPayload = {
      role: 'lecturer',
      fullName,
      email,
      staffId,
      departmentNote: input.departmentNote?.trim() || '',
      consentAccepted: true,
      consentVersion: '2026.1',
    };

    try {
      const completeFn = httpsCallable<CompleteRegistrationPayload, { ok: boolean }>(
        functions,
        'completeRegistration'
      );
      await completeFn(payload);
      profilePersisted = true;
    } catch (fnErr) {
      if (!isFunctionUnavailable(fnErr)) throw fnErr;
      const now = serverTimestamp();
      await setDoc(doc(db, 'users', cred.user.uid), {
        ...payload,
        status: 'pending',
        consentAt: now,
        createdAt: now,
        updatedAt: now,
      });
      await setDoc(doc(db, 'loginLookup', makeLookupKey(staffId)), {
        uid: cred.user.uid,
        email,
        role: 'lecturer',
      });
      profilePersisted = true;
    }

    try {
      await cred.user.getIdToken(true);
    } catch {
      // Never delete a persisted account if token refresh fails transiently
    }
  } catch (err) {
    if (!profilePersisted && createdUid && auth.currentUser?.uid === createdUid) {
      try {
        await auth.currentUser.delete();
      } catch {
        await firebaseSignOut(auth);
      }
    }
    throw new Error(mapFirebaseAuthError(err));
  }
}

export async function requestPasswordReset(email: string): Promise<void> {
  const normalized = normalizeEmail(email);
  if (!isValidEmail(normalized)) {
    throw new Error('Enter a valid email address.');
  }
  try {
    await sendPasswordResetEmail(auth, normalized);
  } catch (err) {
    throw new Error(mapFirebaseAuthError(err));
  }
}

export async function requestDataDeletion(): Promise<void> {
  try {
    const fn = httpsCallable<Record<string, never>, { ok: boolean }>(
      functions,
      'requestDataDeletion'
    );
    await fn({});
  } catch (fnErr) {
    if (!isFunctionUnavailable(fnErr) || !auth.currentUser) throw fnErr;
    const uid = auth.currentUser.uid;
    const now = serverTimestamp();
    await updateDoc(doc(db, 'users', uid), {
      deletionRequestedAt: now,
      updatedAt: now,
    });
    await setDoc(doc(db, 'privacyRequests', uid), {
      uid,
      type: 'data_deletion',
      status: 'requested',
      requestedAt: now,
    });
  }
}

export async function signOutAccount(): Promise<void> {
  await firebaseSignOut(auth);
}
