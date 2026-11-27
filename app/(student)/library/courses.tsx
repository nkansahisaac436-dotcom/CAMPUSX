import React, { useEffect, useState } from 'react';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { ScrollView, StyleSheet, Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ListRow } from '@/components/ui/ListRow';
import { ScreenState } from '@/components/ui/ScreenState';
import { TopPageHeader } from '@/components/ui/TopPageHeader';
import { fetchCourses } from '@/services/repositoryService';
import { colors, spacing } from '@/theme/tokens';
import { typography } from '@/theme/typography';
import { AcademicLevel, Course, SemesterNumber } from '@/types/models';

export default function LibraryCoursesScreen() {
  const router = useRouter();
  const { programmeId, programmeName, level, semester } = useLocalSearchParams<{
    programmeId: string;
    programmeName?: string;
    level: string;
    semester: string;
  }>();

  const [loading, setLoading] = useState(true);
  const [courses, setCourses] = useState<Course[]>([]);

  useEffect(() => {
    let active = true;
    (async () => {
      setLoading(true);
      try {
        const list = await fetchCourses({
          programmeId,
          level: Number(level) as AcademicLevel,
          semester: Number(semester) as SemesterNumber,
        });
        if (active) setCourses(list);
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [programmeId, level, semester]);

  if (loading) {
    return <ScreenState mode="loading" title="Loading courses..." />;
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <TopPageHeader
        eyebrow={`${(programmeName ?? 'PROGRAMME').toUpperCase()} · L${level} · SEM ${semester}`}
        title="Courses"
        onBack={() => router.back()}
      />
      <ScrollView contentContainerStyle={styles.content}>
        {courses.length === 0 ? (
          <Text style={typography.caption}>
            No courses found for Level {level}, Semester {semester}.
          </Text>
        ) : (
          courses.map((course) => (
            <ListRow
              key={course.id}
              title={`${course.code} · ${course.title}`}
              subtitle={`Level ${course.level} · Semester ${course.semester}`}
              onPress={() =>
                router.push({
                  pathname: '/(student)/library/course-materials',
                  params: { courseId: course.id },
                })
              }
              showChevron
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
});
