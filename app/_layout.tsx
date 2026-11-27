import React, { useEffect } from 'react';
import {
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
  useFonts,
} from '@expo-google-fonts/inter';
import { Stack, useRouter, useSegments } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ScreenState } from '@/components/ui/ScreenState';
import { AuthProvider, useAuth } from '@/context/AuthContext';
import { UserRole, UserStatus } from '@/types/models';

SplashScreen.preventAutoHideAsync().catch(() => {});

function RoleGate() {
  const { firebaseUser, profile, claimsRole, claimsStatus, loading } = useAuth();
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    if (loading) return;

    const segmentList = segments as string[];
    const currentGroup = segmentList[0];
    const currentScreen = segmentList[1];

    if (!firebaseUser || !profile) {
      if (currentGroup !== '(auth)') {
        router.replace('/(auth)/login');
      }
      return;
    }

    const effectiveRole: UserRole = claimsRole ?? profile.role;
    const effectiveStatus: UserStatus = claimsStatus ?? profile.status;

    if (effectiveStatus !== 'active') {
      if (currentGroup !== '(auth)' || currentScreen !== 'pending-approval') {
        router.replace('/(auth)/pending-approval');
      }
      return;
    }

    if (effectiveRole === 'student' && currentGroup !== '(student)') {
      router.replace('/(student)/home');
    } else if (effectiveRole === 'lecturer' && currentGroup !== '(lecturer)') {
      router.replace('/(lecturer)/dashboard');
    } else if (effectiveRole === 'admin' && currentGroup !== '(admin)') {
      router.replace('/(admin)/overview');
    }
  }, [firebaseUser, profile, claimsRole, claimsStatus, loading, segments, router]);

  if (loading) {
    return <ScreenState mode="loading" title="Loading CampusSphere..." />;
  }

  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="index" />
      <Stack.Screen name="(auth)" />
      <Stack.Screen name="(student)" />
      <Stack.Screen name="(lecturer)" />
      <Stack.Screen name="(admin)" />
    </Stack>
  );
}

export default function RootLayout() {
  const [fontsLoaded] = useFonts({
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
  });

  useEffect(() => {
    if (fontsLoaded) {
      SplashScreen.hideAsync().catch(() => {});
    }
  }, [fontsLoaded]);

  if (!fontsLoaded) {
    return null;
  }

  return (
    <SafeAreaProvider>
      <AuthProvider>
        <StatusBar style="dark" />
        <RoleGate />
      </AuthProvider>
    </SafeAreaProvider>
  );
}
