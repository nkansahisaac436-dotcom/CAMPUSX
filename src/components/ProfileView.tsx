import React, { useState } from 'react';
import { Alert, Modal, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ACT_843_NOTICE_PARAGRAPHS } from '@/components/Act843ConsentBox';
import { Button } from '@/components/ui/Button';
import { useAuth } from '@/context/AuthContext';
import { requestDataDeletion } from '@/services/authService';
import { colors, radii, spacing } from '@/theme/tokens';
import { fontFamilies, typography } from '@/theme/typography';

export function ProfileView() {
  const { profile, signOut } = useAuth();
  const [consentOpen, setConsentOpen] = useState(false);
  const [requestingDelete, setRequestingDelete] = useState(false);

  const handleRequestDeletion = () => {
    Alert.alert(
      'Request data deletion',
      'This notifies Pentecost University administration to delete your account and personal records under Ghana Act 843. Continue?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Submit request',
          style: 'destructive',
          onPress: async () => {
            setRequestingDelete(true);
            try {
              await requestDataDeletion();
              Alert.alert(
                'Request recorded',
                'Your data deletion request has been logged for the Admin office.'
              );
            } catch (err) {
              Alert.alert(
                'Unable to submit',
                err instanceof Error ? err.message : 'Please try again later.'
              );
            } finally {
              setRequestingDelete(false);
            }
          },
        },
      ]
    );
  };

  if (!profile) {
    return null;
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.topRow}>
          <View>
            <Text style={typography.eyebrow}>ACCOUNT</Text>
            <Text style={typography.h1}>{profile.fullName || 'Profile'}</Text>
          </View>
          <Text style={styles.puBadge}>PU</Text>
        </View>

        <View style={styles.card}>
          <View style={styles.row}>
            <Text style={styles.rowLabel}>Role</Text>
            <Text style={styles.rowValue}>
              {profile.role.charAt(0).toUpperCase() + profile.role.slice(1)}
            </Text>
          </View>
          {profile.studentId ? (
            <View style={styles.row}>
              <Text style={styles.rowLabel}>Student ID</Text>
              <Text style={styles.rowValue}>{profile.studentId}</Text>
            </View>
          ) : null}
          {profile.staffId ? (
            <View style={styles.row}>
              <Text style={styles.rowLabel}>Staff ID</Text>
              <Text style={styles.rowValue}>{profile.staffId}</Text>
            </View>
          ) : null}
          <View style={styles.row}>
            <Text style={styles.rowLabel}>Email</Text>
            <Text style={styles.rowValue}>{profile.email}</Text>
          </View>
          {profile.programmeName ? (
            <View style={styles.row}>
              <Text style={styles.rowLabel}>Programme</Text>
              <Text style={styles.rowValue}>{profile.programmeName}</Text>
            </View>
          ) : null}
          {profile.level ? (
            <View style={styles.row}>
              <Text style={styles.rowLabel}>Level</Text>
              <Text style={styles.rowValue}>{profile.level}</Text>
            </View>
          ) : null}
          <View style={[styles.row, styles.rowLast]}>
            <Text style={styles.rowLabel}>Status</Text>
            <Text style={styles.rowValue}>
              {profile.status.charAt(0).toUpperCase() + profile.status.slice(1)}
            </Text>
          </View>
        </View>

        <Text style={[typography.eyebrow, styles.sectionTitle]}>
          PRIVACY & GHANA ACT 843
        </Text>
        <View style={styles.card}>
          <View style={styles.row}>
            <Text style={styles.rowLabel}>Consent status</Text>
            <Text style={styles.rowValue}>
              {profile.consentAccepted ? 'Accepted' : 'Pending'}
            </Text>
          </View>
          <View style={[styles.row, styles.rowLast]}>
            <Text style={styles.rowLabel}>Consent timestamp</Text>
            <Text style={styles.rowValue}>
              {profile.consentAt
                ? new Date(profile.consentAt).toLocaleString()
                : 'Recorded'}
            </Text>
          </View>
        </View>

        <Button
          title="View Act 843 consent notice"
          onPress={() => setConsentOpen(true)}
          variant="outline"
          style={styles.actionBtn}
        />

        <Button
          title={
            profile.deletionRequestedAt
              ? 'Deletion request submitted'
              : 'Delete my data'
          }
          onPress={handleRequestDeletion}
          disabled={Boolean(profile.deletionRequestedAt)}
          loading={requestingDelete}
          variant="outline"
          style={styles.actionBtn}
        />

        <Button title="Log out" onPress={signOut} variant="navy" />
      </ScrollView>

      <Modal
        visible={consentOpen}
        animationType="slide"
        transparent
        onRequestClose={() => setConsentOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={typography.eyebrow}>GHANA ACT 843</Text>
            <Text style={[typography.h2, styles.modalTitle]}>
              Your Privacy & Consent Record
            </Text>
            <ScrollView style={styles.modalBody}>
              {ACT_843_NOTICE_PARAGRAPHS.map((paragraph, idx) => (
                <Text key={idx} style={styles.paragraph}>
                  {paragraph}
                </Text>
              ))}
              <Text style={styles.stamp}>
                Consented:{' '}
                {profile.consentAt
                  ? new Date(profile.consentAt).toISOString()
                  : 'Recorded'}
              </Text>
            </ScrollView>
            <Button
              title="Close"
              onPress={() => setConsentOpen(false)}
              variant="navy"
            />
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.white,
  },
  content: {
    padding: spacing.xl,
    paddingBottom: spacing.xxxl,
  },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: spacing.xl,
  },
  puBadge: {
    fontFamily: fontFamilies.bold,
    fontSize: 13,
    color: colors.navy,
  },
  sectionTitle: {
    marginBottom: spacing.sm,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.card,
    borderWidth: 1,
    borderColor: colors.line,
    paddingHorizontal: spacing.lg,
    marginBottom: spacing.xl,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
    gap: spacing.md,
  },
  rowLast: {
    borderBottomWidth: 0,
  },
  rowLabel: {
    ...typography.caption,
    color: colors.muted,
  },
  rowValue: {
    fontFamily: fontFamilies.medium,
    fontSize: 14,
    color: colors.ink,
    flexShrink: 1,
    textAlign: 'right',
  },
  actionBtn: {
    marginBottom: spacing.md,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(27, 35, 51, 0.45)',
    justifyContent: 'flex-end',
  },
  modalCard: {
    backgroundColor: colors.white,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: spacing.xxl,
    maxHeight: '80%',
  },
  modalTitle: {
    marginTop: 4,
    marginBottom: spacing.md,
  },
  modalBody: {
    marginBottom: spacing.lg,
  },
  paragraph: {
    ...typography.body,
    fontSize: 14,
    marginBottom: spacing.md,
  },
  stamp: {
    ...typography.small,
    color: colors.navy,
    marginTop: spacing.sm,
  },
});
