import React, { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AuthHeader } from '@/components/AuthHeader';
import { Button } from '@/components/ui/Button';
import { useAuth } from '@/context/AuthContext';
import { colors, radii, spacing } from '@/theme/tokens';
import { fontFamilies, typography } from '@/theme/typography';

export default function PendingApprovalScreen() {
  const { profile, claimsStatus, refreshAuthState, signOut } = useAuth();
  const [checking, setChecking] = useState(false);

  const effectiveStatus = claimsStatus ?? profile?.status ?? 'pending';
  const isSuspended = effectiveStatus === 'suspended';
  const isRejected = effectiveStatus === 'rejected';

  const handleCheck = async () => {
    setChecking(true);
    try {
      await refreshAuthState();
    } finally {
      setChecking(false);
    }
  };

  const title = isSuspended
    ? 'Account suspended'
    : isRejected
      ? 'Registration not approved'
      : 'Pending approval';

  const subtitle = isSuspended
    ? 'Contact Pentecost University administration'
    : isRejected
      ? 'Your account request could not be verified'
      : 'Your university account is under review';

  return (
    <SafeAreaView style={styles.safeArea} edges={['bottom']}>
      <ScrollView contentContainerStyle={styles.scrollContent} bounces={false}>
        <AuthHeader title={title} subtitle={subtitle} compact />

        <View style={styles.body}>
          <View style={styles.card}>
            <Text style={typography.eyebrow}>ACCOUNT STATUS</Text>
            <Text style={[typography.h2, styles.statusTitle]}>
              {isSuspended
                ? 'Suspended'
                : isRejected
                  ? 'Rejected'
                  : 'Waiting for Admin approval'}
            </Text>
            <Text style={styles.description}>
              {isSuspended
                ? 'Access to CampusSphere has been temporarily suspended by an administrator. Reach out to the university Admin office for assistance.'
                : isRejected
                  ? 'The administrator could not verify your submitted ID against Pentecost University records.'
                  : 'An administrator will verify your Pentecost University ID against official records. Once approved, this screen unlocks automatically.'}
            </Text>

            {profile ? (
              <View style={styles.metaList}>
                <View style={styles.metaRow}>
                  <Text style={styles.metaLabel}>Name</Text>
                  <Text style={styles.metaValue}>{profile.fullName}</Text>
                </View>
                <View style={styles.metaRow}>
                  <Text style={styles.metaLabel}>Role</Text>
                  <Text style={styles.metaValue}>
                    {profile.role.charAt(0).toUpperCase() + profile.role.slice(1)}
                  </Text>
                </View>
                <View style={styles.metaRow}>
                  <Text style={styles.metaLabel}>
                    {profile.role === 'student' ? 'Student ID' : 'Staff ID'}
                  </Text>
                  <Text style={styles.metaValue}>
                    {profile.studentId || profile.staffId || profile.email}
                  </Text>
                </View>
                <View style={[styles.metaRow, styles.metaRowLast]}>
                  <Text style={styles.metaLabel}>Email</Text>
                  <Text style={styles.metaValue}>{profile.email}</Text>
                </View>
              </View>
            ) : null}
          </View>

          {!isSuspended && !isRejected ? (
            <Button
              title="Refresh approval status"
              onPress={handleCheck}
              loading={checking}
              variant="navy"
              style={styles.button}
            />
          ) : null}

          <Button title="Sign out" onPress={signOut} variant="outline" />
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.white,
  },
  scrollContent: {
    flexGrow: 1,
    backgroundColor: colors.white,
  },
  body: {
    padding: spacing.xxl,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.card,
    borderWidth: 1,
    borderColor: colors.line,
    padding: spacing.xl,
    marginBottom: spacing.xl,
  },
  statusTitle: {
    marginTop: 6,
    marginBottom: spacing.sm,
    color: colors.navy,
  },
  description: {
    ...typography.caption,
    color: colors.ink,
    lineHeight: 20,
    marginBottom: spacing.lg,
  },
  metaList: {
    borderTopWidth: 1,
    borderTopColor: colors.line,
    paddingTop: spacing.md,
  },
  metaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
    gap: spacing.md,
  },
  metaRowLast: {
    borderBottomWidth: 0,
  },
  metaLabel: {
    ...typography.caption,
    color: colors.muted,
  },
  metaValue: {
    fontFamily: fontFamilies.medium,
    fontSize: 13,
    color: colors.ink,
    flexShrink: 1,
    textAlign: 'right',
  },
  button: {
    marginBottom: spacing.md,
  },
});
