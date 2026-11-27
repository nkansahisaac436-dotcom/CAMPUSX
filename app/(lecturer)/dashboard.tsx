import React, { useEffect, useState } from 'react';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { db } from '@/config/firebase';
import { useAuth } from '@/context/AuthContext';
import { colors, radii, spacing } from '@/theme/tokens';
import { fontFamilies, typography } from '@/theme/typography';
import { Course } from '@/types/models';

export default function LecturerDashboardScreen() {
  const { profile } = useAuth();
  const [courses, setCourses] = useState<Course[]>([]);
  const [totalDownloads, setTotalDownloads] = useState(0);

  useEffect(() => {
    if (!profile?.uid) return;
    const unsubCourses = onSnapshot(
      query(
        collection(db, 'courses'),
        where('lecturerIds', 'array-contains', profile.uid)
      ),
      (snap) => {
        setCourses(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Course, 'id'>) }))
        );
      },
      () => {}
    );

    const unsubMaterials = onSnapshot(
      query(collection(db, 'materials'), where('uploadedBy', '==', profile.uid)),
      (snap) => {
        const sum = snap.docs.reduce((acc, d) => {
          const count = Number(d.data()?.downloadCount ?? 0);
          return acc + (Number.isFinite(count) ? count : 0);
        }, 0);
        setTotalDownloads(sum);
      },
      () => {}
    );

    return () => {
      unsubCourses();
      unsubMaterials();
    };
  }, [profile?.uid]);

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.topRow}>
          <View>
            <Text style={typography.eyebrow}>WELCOME</Text>
            <Text style={typography.h1}>{profile?.fullName || 'Lecturer'}</Text>
          </View>
          <Text style={styles.puMark}>PU</Text>
        </View>

        <View style={styles.statCard}>
          <Text style={styles.statLabel}>Total downloads this semester</Text>
          <Text style={styles.statValue}>{totalDownloads.toLocaleString()}</Text>
        </View>

        <Text style={[typography.eyebrow, styles.sectionTitle]}>MY COURSES</Text>
        {courses.length === 0 ? (
          <View style={styles.emptyRow}>
            <Text style={typography.caption}>
              No courses assigned yet. An administrator assigns courses to your account.
            </Text>
          </View>
        ) : (
          courses.map((course) => (
            <View key={course.id} style={styles.courseRow}>
              <Text style={typography.title}>
                {course.code} · {course.title}
              </Text>
              <Text style={typography.caption}>
                Level {course.level} · Semester {course.semester}
              </Text>
            </View>
          ))
        )}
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
  statCard: {
    backgroundColor: colors.navy,
    borderRadius: radii.card,
    padding: spacing.xl,
    marginBottom: spacing.xxl,
  },
  statLabel: {
    fontFamily: fontFamilies.regular,
    fontSize: 12,
    color: colors.surface,
    opacity: 0.9,
  },
  statValue: {
    fontFamily: fontFamilies.bold,
    fontSize: 28,
    color: colors.white,
    marginTop: 6,
  },
  sectionTitle: {
    marginBottom: spacing.sm,
  },
  emptyRow: {
    paddingVertical: spacing.lg,
    borderTopWidth: 1,
    borderColor: colors.line,
  },
  courseRow: {
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
});
