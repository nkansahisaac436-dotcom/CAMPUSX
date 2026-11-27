import { Stack } from 'expo-router';

export default function LibraryStackLayout() {
  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="index" />
      <Stack.Screen name="departments" />
      <Stack.Screen name="programmes" />
      <Stack.Screen name="level-semester" />
      <Stack.Screen name="courses" />
      <Stack.Screen name="course-materials" />
      <Stack.Screen name="material-detail" />
    </Stack>
  );
}
