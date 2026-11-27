import React, { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button } from '@/components/ui/Button';
import { ListRow } from '@/components/ui/ListRow';
import { PillChip } from '@/components/ui/PillChip';
import { ScreenState } from '@/components/ui/ScreenState';
import { TopPageHeader } from '@/components/ui/TopPageHeader';
import { useAuth } from '@/context/AuthContext';
import {
  fetchAllUsers,
  setUserStatusRemote,
} from '@/services/adminToolsService';
import { colors, radii, spacing, touchTarget } from '@/theme/tokens';
import { fontFamilies, typography } from '@/theme/typography';
import { UserProfile, UserRole } from '@/types/models';

type RoleFilter = 'all' | UserRole;

export default function AdminUsersScreen() {
  const { profile, signOut } = useAuth();
  const [loading, setLoading] = useState(true);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<RoleFilter>('all');

  const loadUsers = useCallback(async () => {
    setLoading(true);
    try {
      const list = await fetchAllUsers();
      setUsers(list);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  const trimmed = search.trim().toLowerCase();
  const filtered = users.filter((u) => {
    if (roleFilter !== 'all' && u.role !== roleFilter) return false;
    if (!trimmed) return true;
    return (
      u.fullName.toLowerCase().includes(trimmed) ||
      u.email.toLowerCase().includes(trimmed) ||
      (u.studentId ?? '').toLowerCase().includes(trimmed) ||
      (u.staffId ?? '').toLowerCase().includes(trimmed)
    );
  });

  const handleToggleSuspend = (u: UserProfile) => {
    if (u.uid === profile?.uid) {
      Alert.alert('Not allowed', 'You cannot suspend your own active Admin account.');
      return;
    }
    const nextStatus = u.status === 'suspended' ? 'active' : 'suspended';
    const actionLabel = nextStatus === 'suspended' ? 'Suspend' : 'Reactivate';

    Alert.alert(
      `${actionLabel} account`,
      `${actionLabel} ${u.fullName} (${u.email})?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: actionLabel,
          style: nextStatus === 'suspended' ? 'destructive' : 'default',
          onPress: async () => {
            try {
              await setUserStatusRemote(u.uid, nextStatus);
              await loadUsers();
            } catch (err) {
              Alert.alert(
                'Update failed',
                err instanceof Error ? err.message : 'Unable to update user.'
              );
            }
          },
        },
      ]
    );
  };

  if (loading) {
    return <ScreenState mode="loading" title="Loading users..." />;
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <TopPageHeader eyebrow="ADMINISTRATION" title="Users" />

      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.searchBox}>
          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder="Search by name, ID, or email"
            placeholderTextColor={colors.muted}
            style={styles.searchInput}
          />
        </View>

        <View style={styles.filterRow}>
          {(['all', 'student', 'lecturer', 'admin'] as RoleFilter[]).map((r) => (
            <PillChip
              key={r}
              label={r === 'all' ? 'All' : r.charAt(0).toUpperCase() + r.slice(1)}
              selected={roleFilter === r}
              onPress={() => setRoleFilter(r)}
            />
          ))}
        </View>

        {filtered.length === 0 ? (
          <Text style={[typography.caption, styles.emptyText]}>
            No matching users found.
          </Text>
        ) : (
          filtered.map((u) => (
            <ListRow
              key={u.uid}
              title={u.fullName}
              subtitle={`${u.role} · ${u.status} · ${
                u.studentId || u.staffId || u.email
              }${u.deletionRequestedAt ? ' · Deletion requested' : ''}`}
              actionLabel={
                u.uid === profile?.uid
                  ? 'You'
                  : u.status === 'suspended'
                    ? 'Reactivate'
                    : 'Suspend'
              }
              actionSelected={u.status === 'suspended'}
              onActionPress={() => handleToggleSuspend(u)}
            />
          ))
        )}

        <Button
          title="Log out of Admin"
          onPress={signOut}
          variant="outline"
          style={styles.logoutBtn}
        />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.white },
  content: { paddingHorizontal: spacing.xl, paddingBottom: spacing.xxxl },
  searchBox: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radii.button,
    paddingHorizontal: spacing.md,
    minHeight: touchTarget.minHeight,
    justifyContent: 'center',
    marginBottom: spacing.md,
  },
  searchInput: {
    fontFamily: fontFamilies.regular,
    fontSize: 14,
    color: colors.ink,
    paddingVertical: 10,
  },
  filterRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    marginBottom: spacing.lg,
  },
  emptyText: {
    paddingVertical: spacing.xl,
  },
  logoutBtn: {
    marginTop: spacing.xxl,
  },
});
