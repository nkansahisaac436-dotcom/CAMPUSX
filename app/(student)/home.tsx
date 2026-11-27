import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '@/context/AuthContext';
import { colors, spacing } from '@/theme/tokens';
import { fontFamilies, typography } from '@/theme/typography';

export default function StudentHomeScreen() {
  const { profile } = useAuth();

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <View style={styles.container}>
        <View style={styles.headerRow}>
          <View>
            <Text style={typography.eyebrow}>STUDENT PORTAL</Text>
            <Text style={typography.h1}>
              {profile?.fullName ? `Welcome, ${profile.fullName}` : 'CampusSphere'}
            </Text>
          </View>
          <Text style={styles.puMark}>PU</Text>
        </View>
        <View style={styles.noticeBox}>
          <Text style={typography.title}>Academic Repository</Text>
          <Text style={[typography.caption, styles.noticeText]}>
            No faculties or recent materials have been published yet. Course browsing,
            The Vault, and offline downloads are scheduled for Sprint 2.
          </Text>
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.white },
  container: { flex: 1, padding: spacing.xl },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: spacing.xl,
  },
  puMark: {
    fontFamily: fontFamilies.bold,
    fontSize: 13,
    color: colors.navy,
  },
  noticeBox: {
    paddingVertical: spacing.lg,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: colors.line,
  },
  noticeText: {
    marginTop: spacing.xs,
  },
});
