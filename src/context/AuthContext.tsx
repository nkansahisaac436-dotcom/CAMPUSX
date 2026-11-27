import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import { doc, onSnapshot } from 'firebase/firestore';
import { auth, db } from '@/config/firebase';
import { signOutAccount } from '@/services/authService';
import { UserProfile, UserRole, UserStatus } from '@/types/models';

interface AuthContextValue {
  firebaseUser: User | null;
  profile: UserProfile | null;
  claimsRole: UserRole | null;
  claimsStatus: UserStatus | null;
  loading: boolean;
  refreshAuthState: () => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

function toIsoString(value: unknown): string | null {
  if (!value) return null;
  if (typeof value === 'string') return value;
  if (typeof (value as { toDate?: () => Date }).toDate === 'function') {
    return (value as { toDate: () => Date }).toDate().toISOString();
  }
  return null;
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [claimsRole, setClaimsRole] = useState<UserRole | null>(null);
  const [claimsStatus, setClaimsStatus] = useState<UserStatus | null>(null);
  const [loading, setLoading] = useState(true);

  const syncClaims = useCallback(async (user: User, forceRefresh = false) => {
    const tokenResult = await user.getIdTokenResult(forceRefresh);
    setClaimsRole((tokenResult.claims.role as UserRole | undefined) ?? null);
    setClaimsStatus((tokenResult.claims.status as UserStatus | undefined) ?? null);
  }, []);

  useEffect(() => {
    let unsubProfile: (() => void) | null = null;

    const unsubAuth = onAuthStateChanged(auth, async (user) => {
      if (unsubProfile) {
        unsubProfile();
        unsubProfile = null;
      }

      setFirebaseUser(user);

      if (!user) {
        setProfile(null);
        setClaimsRole(null);
        setClaimsStatus(null);
        setLoading(false);
        return;
      }

      setLoading(true);
      try {
        await syncClaims(user, false);
      } catch {
        // Claims may not be populated yet during sign-up
      }

      unsubProfile = onSnapshot(
        doc(db, 'users', user.uid),
        async (snap) => {
          if (!snap.exists()) {
            setProfile(null);
            setLoading(false);
            return;
          }
          const raw = snap.data();
          const nextProfile: UserProfile = {
            uid: snap.id,
            role: raw.role,
            status: raw.status,
            fullName: raw.fullName ?? '',
            email: raw.email ?? user.email ?? '',
            studentId: raw.studentId,
            staffId: raw.staffId,
            programmeId: raw.programmeId,
            programmeName: raw.programmeName,
            departmentNote: raw.departmentNote,
            level: raw.level,
            consentAccepted: Boolean(raw.consentAccepted),
            consentAt: toIsoString(raw.consentAt),
            consentVersion: raw.consentVersion,
            deletionRequestedAt: toIsoString(raw.deletionRequestedAt),
            createdAt: toIsoString(raw.createdAt),
            updatedAt: toIsoString(raw.updatedAt),
          };
          setProfile(nextProfile);
          try {
            await syncClaims(user, true);
          } catch {
            // Keep existing claims if offline
          }
          setLoading(false);
        },
        () => {
          setLoading(false);
        }
      );
    });

    return () => {
      unsubAuth();
      if (unsubProfile) unsubProfile();
    };
  }, [syncClaims]);

  const refreshAuthState = useCallback(async () => {
    if (!auth.currentUser) return;
    await syncClaims(auth.currentUser, true);
  }, [syncClaims]);

  const signOut = useCallback(async () => {
    await signOutAccount();
  }, []);

  return (
    <AuthContext.Provider
      value={{
        firebaseUser,
        profile,
        claimsRole,
        claimsStatus,
        loading,
        refreshAuthState,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
}
