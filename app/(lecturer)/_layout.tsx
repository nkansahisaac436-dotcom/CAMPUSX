import { Tabs } from 'expo-router';
import { RoleTabBar } from '@/components/RoleTabBar';

export default function LecturerTabsLayout() {
  return (
    <Tabs
      tabBar={(props) => <RoleTabBar {...props} />}
      screenOptions={{ headerShown: false }}
    >
      <Tabs.Screen name="dashboard" options={{ title: 'Dashboard' }} />
      <Tabs.Screen name="upload" options={{ title: 'Upload' }} />
      <Tabs.Screen name="my-courses" options={{ title: 'My courses' }} />
      <Tabs.Screen name="profile" options={{ title: 'Profile' }} />
    </Tabs>
  );
}
