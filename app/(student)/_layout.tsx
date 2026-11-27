import { Tabs } from 'expo-router';
import { RoleTabBar } from '@/components/RoleTabBar';

export default function StudentTabsLayout() {
  return (
    <Tabs
      tabBar={(props) => <RoleTabBar {...props} />}
      screenOptions={{ headerShown: false }}
    >
      <Tabs.Screen name="home" options={{ title: 'Home' }} />
      <Tabs.Screen name="library" options={{ title: 'Library' }} />
      <Tabs.Screen name="sphere-ai" options={{ title: 'Sphere AI' }} />
      <Tabs.Screen name="saved" options={{ title: 'Saved' }} />
      <Tabs.Screen name="profile" options={{ title: 'Profile' }} />
    </Tabs>
  );
}
