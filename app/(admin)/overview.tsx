import React, { useEffect, useState } from 'react';
import { useRouter } from 'expo-router';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ListRow } from '@/components/ui/ListRow';
import { TopPageHeader } from '@/components/ui/TopPageHeader';
import { db } from '@/config/firebase';
import { colors, radii, spacing } from '@/theme/tokens';
import { fontFamilies, typography } from '@/theme/typography';
import { Material, UserProfile } from '@/types/models';

export default function AdminOverviewScreen() {
  const router = useRouter();
  const [studentCount, setStudentCount] = useState(0);
  const [lecturerCount, setLecturerCount] = useState(0);
  const [pendingUsers, setPendingUsers] = useState<UserProfile[]>([]);
  const [uploadsToModerate, setUploadsToModerate] = useState<Material[]>([]);

  useEffect(() => {
    const unsubUsers = onSnapshot(
      collection(db, 'users'),
      (snap) => {
        let students = 0;
        let lecturers = 0;
        const pending: UserProfile[] = [];
        snap.forEach((d) => {
          const data = d.data() as Omit<UserProfile, 'uid'>;
          if (data.role === 'student' && data.status === 'active') students += 1;
          if (data.role === 'lecturer' && data.status === 'active') lecturers += 1;
          if (data.status === 'pending') {
            pending.push({ uid: d.id, ...data });
          }
        });
        setStudentCount(students);
        setLecturerCount(lecturers);
        setPendingUsers(pending);
      },
      () => {}
    );

    const unsubMaterials = onSnapshot(
      query(collection(db, 'materials'), where('status', 'in', ['flagged', 'published'])),
      (snap) => {
        const list = snap.docs
          .map((d) => ({
            id: d.id,
            ...(d.data() as Omit<Material, 'id'> & { moderatedAt?: unknown }),
          }))
          .filter((m) => m.status === 'flagged' || !m.moderatedAt);
        setUploadsToModerate(list);
      },
      () => {}
    );

    return () => {
      unsubUsers();
      unsubMaterials();
    };
  }, []);

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <TopPageHeader eyebrow="ADMINISTRATION" title="Overview" />

      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.statsRow}>
          <View style={styles.statCard}>
            <Text style={styles.statLabel}>Students</Text>
            <Text style={styles.statValue}>{studentCount.toLocaleString()}</Text>
          </View>
          <View style={styles.statCard}>
            <Text style={styles.statLabel}>Lecturers</Text>
            <Text style={styles.statValue}>{lecturerCount.toLocaleString()}</Text>
          </View>
        </View>

        <Text style={[typography.eyebrow, styles.sectionTitle]}>
          WAITING FOR APPROVAL
        </Text>
        {pendingUsers.length === 0 ? (
          <View style={styles.emptyRow}>
            <Text style={typography.caption}>No accounts waiting for approval.</Text>
          </View>
        ) : (
          pendingUsers.slice(0, 5).map((u) => (
            <ListRow
              key={u.uid}
              title={u.fullName}
              subtitle={`${u.role === 'student' ? 'Student' : 'Lecturer'} · ${
                u.studentId || u.staffId || u.email
              }`}
              actionLabel="Review"
              onActionPress={() => router.push('/(admin)/approvals')}
              onPress={() => router.push('/(admin)/approvals')}
            />
          ))
        )}

        <Text style={[typography.eyebrow, styles.sectionTitleTop]}>
          UPLOADS TO MODERATE
        </Text>
        {uploadsToModerate.length === 0 ? (
          <View style={styles.emptyRow}>
            <Text style={typography.caption}>No uploads waiting for moderation.</Text>
          </View>
        ) : (
          uploadsToModerate.slice(0, 5).map((m) => (
            <ListRow
              key={m.id}
              title={m.title}
              subtitle={`${m.uploadedByName || 'Lecturer'} · ${m.status}`}
              actionLabel="Check"
              onActionPress={() => router.push('/(admin)/moderation')}
              onPress={() => router.push('/(admin)/moderation')}
            />
          ))
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.white },
  content: { paddingHorizontal: spacing.xl, paddingBottom: spacing.xxxl },
  statsRow: {
    flexDirection: 'row',
    gap: spacing.md,
    marginBottom: spacing.xxl,
  },
  statCard: {
    flex: 1,
    backgroundColor: colors.navy,
    borderRadius: radii.card,
    padding: spacing.lg,
  },
  statLabel: {
    fontFamily: fontFamilies.regular,
    fontSize: 12,
    color: colors.surface,
    opacity: 0.9,
  },
  statValue: {
    fontFamily: fontFamilies.bold,
    fontSize: 26,
    color: colors.white,
    marginTop: 4,
  },
  sectionTitle: {
    marginBottom: spacing.xs,
  },
  sectionTitleTop: {
    marginTop: spacing.xl,
    marginBottom: spacing.xs,
  },
  emptyRow: {
    paddingVertical: spacing.lg,
    borderTopWidth: 1,
    borderColor: colors.line,
  },
});
