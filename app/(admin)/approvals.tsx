import React, { useEffect, useState } from 'react';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { Alert, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button } from '@/components/ui/Button';
import { TopPageHeader } from '@/components/ui/TopPageHeader';
import { db } from '@/config/firebase';
import { setUserStatusRemote } from '@/services/adminToolsService';
import { colors, radii, spacing } from '@/theme/tokens';
import { fontFamilies, typography } from '@/theme/typography';
import { UserProfile } from '@/types/models';

export default function AdminApprovalsScreen() {
  const [pending, setPending] = useState<UserProfile[]>([]);
  const [busyUid, setBusyUid] = useState<string | null>(null);

  useEffect(() => {
    const unsub = onSnapshot(
      query(collection(db, 'users'), where('status', '==', 'pending')),
      (snap) => {
        setPending(
          snap.docs.map((d) => ({
            uid: d.id,
            ...(d.data() as Omit<UserProfile, 'uid'>),
          }))
        );
      },
      () => {}
    );
    return unsub;
  }, []);

  const handleDecision = (user: UserProfile, decision: 'active' | 'rejected') => {
    const label = decision === 'active' ? 'Approve' : 'Reject';
    Alert.alert(
      `${label} ${user.role}`,
      `Confirm university record verification and ${label.toLowerCase()} ${user.fullName} (${
        user.studentId || user.staffId || user.email
      })?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: label,
          style: decision === 'rejected' ? 'destructive' : 'default',
          onPress: async () => {
            setBusyUid(user.uid);
            try {
              await setUserStatusRemote(user.uid, decision);
            } catch (err) {
              Alert.alert(
                'Action failed',
                err instanceof Error ? err.message : 'Unable to update status.'
              );
            } finally {
              setBusyUid(null);
            }
          },
        },
      ]
    );
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <TopPageHeader eyebrow="ADMINISTRATION" title="Approvals" />

      <ScrollView contentContainerStyle={styles.content}>
        {pending.length === 0 ? (
          <Text style={typography.caption}>
            No pending student or lecturer registrations.
          </Text>
        ) : (
          pending.map((u) => {
            const busy = busyUid === u.uid;
            return (
              <View key={u.uid} style={styles.card}>
                <Text style={typography.eyebrow}>
                  {u.role.toUpperCase()} · PENDING VERIFICATION
                </Text>
                <Text style={[typography.title, styles.name]}>{u.fullName}</Text>
                <Text style={typography.caption}>
                  ID: {u.studentId || u.staffId || 'N/A'} · {u.email}
                </Text>
                {u.programmeName ? (
                  <Text style={typography.caption}>
                    Programme: {u.programmeName} (Level {u.level ?? 100})
                  </Text>
                ) : null}
                {u.departmentNote ? (
                  <Text style={typography.caption}>
                    Department: {u.departmentNote}
                  </Text>
                ) : null}
                <Text style={styles.consentLine}>
                  Act 843 consent: {u.consentAccepted ? 'Accepted' : 'Missing'}
                </Text>

                <View style={styles.actions}>
                  <Button
                    title="Reject"
                    onPress={() => handleDecision(u, 'rejected')}
                    disabled={busy}
                    variant="outline"
                    style={styles.btnHalf}
                  />
                  <Button
                    title="Approve"
                    onPress={() => handleDecision(u, 'active')}
                    loading={busy}
                    variant="navy"
                    style={styles.btnHalf}
                  />
                </View>
              </View>
            );
          })
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.white },
  content: { paddingHorizontal: spacing.xl, paddingBottom: spacing.xxxl },
  card: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radii.card,
    padding: spacing.lg,
    marginBottom: spacing.md,
  },
  name: {
    marginTop: 4,
    marginBottom: 4,
  },
  consentLine: {
    fontFamily: fontFamilies.medium,
    fontSize: 12,
    color: colors.navy,
    marginTop: 6,
    marginBottom: spacing.md,
  },
  actions: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  btnHalf: {
    flex: 1,
  },
});
