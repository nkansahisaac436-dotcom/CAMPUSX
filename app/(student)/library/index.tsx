import React, { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'expo-router';
import { ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ListRow } from '@/components/ui/ListRow';
import { ScreenState } from '@/components/ui/ScreenState';
import { TopPageHeader } from '@/components/ui/TopPageHeader';
import {
  fetchCourses,
  fetchDepartments,
  fetchFaculties,
} from '@/services/repositoryService';
import { colors, radii, spacing, touchTarget } from '@/theme/tokens';
import { fontFamilies, typography } from '@/theme/typography';
import { Course, Department, Faculty } from '@/types/models';

export default function LibraryFacultiesScreen() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [faculties, setFaculties] = useState<Faculty[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [searchQuery, setSearchQuery] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [facs, depts, crs] = await Promise.all([
        fetchFaculties(),
        fetchDepartments(),
        fetchCourses(),
      ]);
      setFaculties(facs);
      setDepartments(depts);
      setCourses(crs);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  if (loading) {
    return <ScreenState mode="loading" title="Loading faculties..." />;
  }

  const trimmed = searchQuery.trim().toLowerCase();
  const matchingCourses = trimmed
    ? courses
        .filter(
          (c) =>
            c.code.toLowerCase().includes(trimmed) ||
            c.title.toLowerCase().includes(trimmed)
        )
        .slice(0, 10)
    : [];

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <TopPageHeader eyebrow="LIBRARY" title="Faculties" />
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.searchBox}>
          <TextInput
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder="Search course code or title"
            placeholderTextColor={colors.muted}
            style={styles.searchInput}
            clearButtonMode="while-editing"
          />
        </View>

        {trimmed ? (
          matchingCourses.length === 0 ? (
            <Text style={typography.caption}>
              No courses match "{searchQuery.trim()}".
            </Text>
          ) : (
            matchingCourses.map((course) => (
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
          )
        ) : faculties.length === 0 ? (
          <Text style={typography.caption}>
            No faculties available yet. An administrator can add faculties in Structure.
          </Text>
        ) : (
          faculties.map((fac) => {
            const deptCount = departments.filter(
              (d) => d.facultyId === fac.id
            ).length;
            return (
              <ListRow
                key={fac.id}
                title={fac.name}
                subtitle={`${deptCount} ${deptCount === 1 ? 'department' : 'departments'}`}
                onPress={() =>
                  router.push({
                    pathname: '/(student)/library/departments',
                    params: { facultyId: fac.id, facultyName: fac.name },
                  })
                }
                showChevron
              />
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
});
