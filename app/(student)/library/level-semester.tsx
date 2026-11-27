import React, { useEffect, useState } from 'react';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button } from '@/components/ui/Button';
import { ListRow } from '@/components/ui/ListRow';
import { PillChip } from '@/components/ui/PillChip';
import { ScreenState } from '@/components/ui/ScreenState';
import { TopPageHeader } from '@/components/ui/TopPageHeader';
import { fetchCourses } from '@/services/repositoryService';
import { colors, spacing } from '@/theme/tokens';
import { typography } from '@/theme/typography';
import { AcademicLevel, Course, SemesterNumber } from '@/types/models';

const LEVELS: AcademicLevel[] = [100, 200, 300, 400];
const SEMESTERS: SemesterNumber[] = [1, 2];

export default function LibraryLevelSemesterScreen() {
  const router = useRouter();
  const { programmeId, programmeName, initialLevel } = useLocalSearchParams<{
    programmeId: string;
    programmeName?: string;
    initialLevel?: string;
  }>();

  const parsedInitial = Number(initialLevel);
  const [level, setLevel] = useState<AcademicLevel>(
    [100, 200, 300, 400].includes(parsedInitial)
      ? (parsedInitial as AcademicLevel)
      : 100
  );
  const [semester, setSemester] = useState<SemesterNumber>(1);
  const [loading, setLoading] = useState(true);
  const [courses, setCourses] = useState<Course[]>([]);

  useEffect(() => {
    let active = true;
    (async () => {
      setLoading(true);
      try {
        const list = await fetchCourses({ programmeId });
        if (active) setCourses(list);
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [programmeId]);

  const filteredCourses = courses.filter(
    (c) => c.level === level && c.semester === semester
  );

  if (loading) {
    return <ScreenState mode="loading" title="Loading courses..." />;
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <TopPageHeader
        eyebrow={(programmeName ?? 'PROGRAMME').toUpperCase()}
        title="Level & semester"
        onBack={() => router.back()}
      />
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={typography.eyebrow}>LEVEL</Text>
        <View style={styles.chipRow}>
          {LEVELS.map((lvl) => (
            <PillChip
              key={lvl}
              label={String(lvl)}
              selected={level === lvl}
              onPress={() => setLevel(lvl)}
            />
          ))}
        </View>

        <Text style={typography.eyebrow}>SEMESTER</Text>
        <View style={styles.chipRow}>
          {SEMESTERS.map((sem) => (
            <PillChip
              key={sem}
              label={`Semester ${sem}`}
              selected={semester === sem}
              onPress={() => setSemester(sem)}
            />
          ))}
        </View>

        <Text style={[typography.eyebrow, styles.coursesEyebrow]}>
          COURSES ({filteredCourses.length})
        </Text>
        {filteredCourses.length === 0 ? (
          <Text style={typography.caption}>
            No courses listed for Level {level}, Semester {semester}.
          </Text>
        ) : (
          filteredCourses.map((course) => (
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

        <Button
          title="View all courses in screen"
          onPress={() =>
            router.push({
              pathname: '/(student)/library/courses',
              params: {
                programmeId,
                programmeName: programmeName ?? 'Programme',
                level: String(level),
                semester: String(semester),
              },
            })
          }
          variant="outline"
          style={styles.allBtn}
        />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.white },
  content: { paddingHorizontal: spacing.xl, paddingBottom: spacing.xxxl },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    marginTop: spacing.sm,
    marginBottom: spacing.lg,
  },
  coursesEyebrow: {
    marginTop: spacing.xs,
    marginBottom: spacing.xs,
  },
  allBtn: {
    marginTop: spacing.xl,
  },
});
