import { Redirect } from 'expo-router';
import { ScreenState } from '@/components/ui/ScreenState';
import { useAuth } from '@/context/AuthContext';

export default function IndexRoute() {
  const { firebaseUser, profile, claimsRole, claimsStatus, loading } = useAuth();

  if (loading) {
    return <ScreenState mode="loading" title="Starting CampusSphere..." />;
  }

  if (!firebaseUser || !profile) {
    return <Redirect href="/(auth)/login" />;
  }

  const status = claimsStatus ?? profile.status;
  const role = claimsRole ?? profile.role;

  if (status !== 'active') {
    return <Redirect href="/(auth)/pending-approval" />;
  }

  if (role === 'lecturer') {
    return <Redirect href="/(lecturer)/dashboard" />;
  }
  if (role === 'admin') {
    return <Redirect href="/(admin)/overview" />;
  }
  return <Redirect href="/(student)/home" />;
}
