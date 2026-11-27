import { Stack } from 'expo-router';

export default function AuthLayout() {
  return (
    <Stack screenOptions={{ headerShown: false, animation: 'fade' }}>
      <Stack.Screen name="login" />
      <Stack.Screen name="register-student" />
      <Stack.Screen name="register-lecturer" />
      <Stack.Screen name="forgot-password" />
      <Stack.Screen name="pending-approval" />
    </Stack>
  );
}
