import React, { useEffect, useState } from 'react';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button } from '@/components/ui/Button';
import { db } from '@/config/firebase';
import { useAuth } from '@/context/AuthContext';
import { colors, radii, spacing } from '@/theme/tokens';
import { fontFamilies, typography } from '@/theme/typography';
import { UserProfile } from '@/types/models';

export default function AdminOverviewScreen() {
  const { signOut } = useAuth();
  const [studentCount, setStudentCount] = useState(0);
  const [lecturerCount, setLecturerCount] = useState(0);
  const [pendingUsers, setPendingUsers] = useState<UserProfile[]>([]);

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

    const unsubFlagged = onSnapshot(
      query(collection(db, 'materials'), where('status', '==', 'flagged')),
      () => {},
      () => {}
    );

    return () => {
      unsubUsers();
      unsubFlagged();
    };
  }, []);

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.topRow}>
          <View>
            <Text style={typography.eyebrow}>ADMINISTRATION</Text>
            <Text style={typography.h1}>Overview</Text>
          </View>
          <Text style={styles.puMark}>PU</Text>
        </View>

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
          WAITING FOR APPROVAL ({pendingUsers.length})
        </Text>
        {pendingUsers.length === 0 ? (
          <View style={styles.emptyRow}>
            <Text style={typography.caption}>No pending sign-ups right now.</Text>
          </View>
        ) : (
          pendingUsers.map((u) => (
            <View key={u.uid} style={styles.listRow}>
              <View style={styles.rowMain}>
                <Text style={typography.title}>{u.fullName}</Text>
                <Text style={typography.caption}>
                  {u.role === 'student' ? 'Student' : 'Lecturer'} ·{' '}
                  {u.studentId || u.staffId || u.email}
                </Text>
              </View>
            </View>
          ))
        )}

        <Button
          title="Log out"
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
  content: { padding: spacing.xl, paddingBottom: spacing.xxxl },
  topRow: {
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
    marginBottom: spacing.sm,
  },
  emptyRow: {
    paddingVertical: spacing.lg,
    borderTopWidth: 1,
    borderColor: colors.line,
  },
  listRow: {
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
  rowMain: {
    flex: 1,
  },
  logoutBtn: {
    marginTop: spacing.xxl,
  },
});
