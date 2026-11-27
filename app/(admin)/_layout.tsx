import { Tabs } from 'expo-router';
import { RoleTabBar } from '@/components/RoleTabBar';

export default function AdminTabsLayout() {
  return (
    <Tabs
      tabBar={(props) => <RoleTabBar {...props} />}
      screenOptions={{ headerShown: false }}
    >
      <Tabs.Screen name="overview" options={{ title: 'Overview' }} />
      <Tabs.Screen name="approvals" options={{ title: 'Approvals' }} />
      <Tabs.Screen name="structure" options={{ title: 'Structure' }} />
      <Tabs.Screen name="users" options={{ title: 'Users' }} />
      <Tabs.Screen
        name="moderation"
        options={{
          title: 'Moderation',
          tabBarItemStyle: { display: 'none' },
        }}
      />
    </Tabs>
  );
}
