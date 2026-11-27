import { collection, getDocs, query, where } from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';
import { db, functions } from '@/config/firebase';
import { Material, UserProfile, UserStatus } from '@/types/models';

export async function setUserStatusRemote(
  targetUid: string,
  status: Extract<UserStatus, 'active' | 'rejected' | 'suspended'>
): Promise<void> {
  const fn = httpsCallable<
    { targetUid: string; status: 'active' | 'rejected' | 'suspended' },
    { ok: boolean }
  >(functions, 'setUserStatus');
  await fn({ targetUid, status });
}

export async function moderateMaterialRemote(
  materialId: string,
  decision: 'approve' | 'reject' | 'remove'
): Promise<void> {
  const fn = httpsCallable<
    { materialId: string; decision: 'approve' | 'reject' | 'remove' },
    { ok: boolean }
  >(functions, 'moderateMaterial');
  await fn({ materialId, decision });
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
