import {
  collection,
  doc,
  getDocs,
  query,
  serverTimestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';
import { auth, db, functions } from '@/config/firebase';
import { Material, UserProfile, UserStatus } from '@/types/models';

function isFunctionUnavailable(err: unknown): boolean {
  const code = (err as { code?: string })?.code ?? '';
  return (
    code === 'functions/not-found' ||
    code === 'functions/unavailable' ||
    code === 'functions/internal'
  );
}

export async function setUserStatusRemote(
  targetUid: string,
  status: Extract<UserStatus, 'active' | 'rejected' | 'suspended'>
): Promise<void> {
  try {
    const fn = httpsCallable<
      { targetUid: string; status: 'active' | 'rejected' | 'suspended' },
      { ok: boolean }
    >(functions, 'setUserStatus');
    await fn({ targetUid, status });
  } catch (err) {
    if (!isFunctionUnavailable(err)) throw err;
    await updateDoc(doc(db, 'users', targetUid), {
      status,
      updatedAt: serverTimestamp(),
    });
  }
}

export async function moderateMaterialRemote(
  materialId: string,
  decision: 'approve' | 'reject' | 'remove'
): Promise<void> {
  try {
    const fn = httpsCallable<
      { materialId: string; decision: 'approve' | 'reject' | 'remove' },
      { ok: boolean }
    >(functions, 'moderateMaterial');
    await fn({ materialId, decision });
  } catch (err) {
    if (!isFunctionUnavailable(err)) throw err;
    const now = serverTimestamp();
    await updateDoc(doc(db, 'materials', materialId), {
      status: decision === 'approve' ? 'published' : 'removed',
      verified: decision === 'approve',
      moderatedAt: now,
      moderatedBy: auth.currentUser?.uid ?? '',
      updatedAt: now,
    });
  }
}

export async function fetchAllUsers(): Promise<UserProfile[]> {
  const snap = await getDocs(collection(db, 'users'));
  return snap.docs
    .map((d) => ({ uid: d.id, ...(d.data() as Omit<UserProfile, 'uid'>) }))
    .sort((a, b) => a.fullName.localeCompare(b.fullName));
}

export async function fetchModerationQueue(): Promise<Material[]> {
  const snap = await getDocs(
    query(collection(db, 'materials'), where('status', 'in', ['flagged', 'published']))
  );
  return snap.docs
    .map((d) => {
      const data = d.data() as Omit<Material, 'id'> & { moderatedAt?: unknown };
      return { ...data, id: d.id };
    })
    .filter((m) => m.status === 'flagged' || !(m as { moderatedAt?: unknown }).moderatedAt);
}
