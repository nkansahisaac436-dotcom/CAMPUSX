import React, { useCallback, useEffect, useState } from 'react';
import { useFocusEffect, useRouter } from 'expo-router';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ListRow } from '@/components/ui/ListRow';
import { ScreenState } from '@/components/ui/ScreenState';
import { useAuth } from '@/context/AuthContext';
import {
  getLastStudied,
  LastStudiedRecord,
} from '@/services/offlineService';
import {
  fetchCourses,
  fetchDepartments,
  fetchFaculties,
} from '@/services/repositoryService';
import { colors, radii, spacing, touchTarget } from '@/theme/tokens';
import { fontFamilies, typography } from '@/theme/typography';
import { Course, Department, Faculty } from '@/types/models';

export default function StudentHomeScreen() {
  const { profile } = useAuth();
  const router = useRouter();

  const [loading, setLoading] = useState(true);
  const [faculties, setFaculties] = useState<Faculty[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [lastStudied, setLastStudied] = useState<LastStudiedRecord | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  const loadData = useCallback(async () => {
    try {
      const [facs, depts, crs, recent] = await Promise.all([
        fetchFaculties(),
        fetchDepartments(),
        fetchCourses(),
        getLastStudied(),
      ]);
      setFaculties(facs);
      setDepartments(depts);
      setCourses(crs);
      setLastStudied(recent);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useFocusEffect(
    useCallback(() => {
      getLastStudied().then(setLastStudied);
    }, [])
  );

  const trimmedQuery = searchQuery.trim().toLowerCase();
  const matchingCourses = trimmedQuery
    ? courses
        .filter(
          (c) =>
            c.code.toLowerCase().includes(trimmedQuery) ||
            c.title.toLowerCase().includes(trimmedQuery)
        )
        .slice(0, 8)
    : [];

  if (loading) {
    return <ScreenState mode="loading" title="Loading CampusSphere..." />;
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.topRow}>
          <View style={styles.greetingCol}>
            <Text style={typography.eyebrow}>PENTECOST UNIVERSITY</Text>
            <Text style={typography.h1} numberOfLines={1}>
              {profile?.fullName ? `Hi, ${profile.fullName.split(' ')[0]}` : 'Home'}
            </Text>
          </View>
          <Text style={styles.puMark}>PU</Text>
        </View>

        <View style={styles.searchBox}>
          <TextInput
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder="Search course code or title (e.g. ITC 401)"
            placeholderTextColor={colors.muted}
            style={styles.searchInput}
            clearButtonMode="while-editing"
            maxFontSizeMultiplier={1.3}
          />
        </View>

        {trimmedQuery ? (
          <View style={styles.section}>
            <Text style={[typography.eyebrow, styles.sectionTitle]}>
              MATCHING COURSES ({matchingCourses.length})
            </Text>
            {matchingCourses.length === 0 ? (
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
            )}
          </View>
        ) : null}

        {lastStudied ? (
          <Pressable
            onPress={() =>
              router.push({
                pathname: '/(student)/library/material-detail',
                params: {
                  materialId: lastStudied.materialId,
                  courseId: lastStudied.courseId,
                },
              })
            }
            accessibilityRole="button"
            style={styles.continueCard}
          >
            <Text style={styles.continueEyebrow}>CONTINUE STUDYING</Text>
            <Text style={styles.continueTitle} numberOfLines={2}>
              {lastStudied.materialTitle}
            </Text>
            <Text style={styles.continueMeta} numberOfLines={1}>
              {lastStudied.courseCode} · {lastStudied.courseTitle}
            </Text>
          </Pressable>
        ) : null}

        {profile?.programmeId ? (
          <View style={styles.section}>
            <Text style={[typography.eyebrow, styles.sectionTitle]}>
              YOUR PROGRAMME
            </Text>
            <ListRow
              title={profile.programmeName || 'My registered programme'}
              subtitle={profile.level ? `Level ${profile.level} shortcut` : 'Quick access'}
              onPress={() =>
                router.push({
                  pathname: '/(student)/library/level-semester',
                  params: {
                    programmeId: profile.programmeId!,
                    programmeName: profile.programmeName ?? 'Programme',
                    initialLevel: String(profile.level ?? 100),
                  },
                })
              }
              showChevron
            />
          </View>
        ) : null}

        <View style={styles.section}>
          <Text style={[typography.eyebrow, styles.sectionTitle]}>FACULTIES</Text>
          {faculties.length === 0 ? (
            <Text style={typography.caption}>
              No faculties have been published yet.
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
        </View>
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
    marginBottom: spacing.lg,
  },
  greetingCol: {
    flex: 1,
    paddingRight: spacing.md,
  },
  puMark: {
    fontFamily: fontFamilies.bold,
    fontSize: 13,
    color: colors.navy,
  },
  searchBox: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radii.button,
    paddingHorizontal: spacing.md,
    minHeight: touchTarget.minHeight + 2,
    justifyContent: 'center',
    marginBottom: spacing.xl,
  },
  searchInput: {
    fontFamily: fontFamilies.regular,
    fontSize: 14,
    color: colors.ink,
    paddingVertical: 10,
  },
  continueCard: {
    backgroundColor: colors.navy,
    borderRadius: radii.card,
    padding: spacing.xl,
    marginBottom: spacing.xl,
  },
  continueEyebrow: {
    fontFamily: fontFamilies.semiBold,
    fontSize: 11,
    letterSpacing: 0.9,
    color: colors.gold,
  },
  continueTitle: {
    fontFamily: fontFamilies.bold,
    fontSize: 18,
    color: colors.white,
    marginTop: 6,
  },
  continueMeta: {
    fontFamily: fontFamilies.regular,
    fontSize: 13,
    color: colors.surface,
    opacity: 0.9,
    marginTop: 4,
  },
  section: {
    marginBottom: spacing.xl,
  },
  sectionTitle: {
    marginBottom: spacing.xs,
  },
});
