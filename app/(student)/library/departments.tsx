import React, { useEffect, useState } from 'react';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { ScrollView, StyleSheet, Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ListRow } from '@/components/ui/ListRow';
import { ScreenState } from '@/components/ui/ScreenState';
import { TopPageHeader } from '@/components/ui/TopPageHeader';
import { fetchDepartments, fetchProgrammes } from '@/services/repositoryService';
import { colors, spacing } from '@/theme/tokens';
import { typography } from '@/theme/typography';
import { Department, Programme } from '@/types/models';

export default function LibraryDepartmentsScreen() {
  const router = useRouter();
  const { facultyId, facultyName } = useLocalSearchParams<{
    facultyId: string;
    facultyName?: string;
  }>();

  const [loading, setLoading] = useState(true);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [programmes, setProgrammes] = useState<Programme[]>([]);

  useEffect(() => {
    let active = true;
    (async () => {
      setLoading(true);
      try {
        const [depts, progs] = await Promise.all([
          fetchDepartments(facultyId),
          fetchProgrammes(),
        ]);
        if (!active) return;
        setDepartments(depts);
        setProgrammes(progs);
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [facultyId]);

  if (loading) {
    return <ScreenState mode="loading" title="Loading departments..." />;
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <TopPageHeader
        eyebrow={`FACULTY OF ${(facultyName ?? 'FACULTY').toUpperCase()}`}
        title="Departments"
        onBack={() => router.back()}
      />
      <ScrollView contentContainerStyle={styles.content}>
        {departments.length === 0 ? (
          <Text style={typography.caption}>
            No departments listed under this faculty yet.
          </Text>
        ) : (
          departments.map((dept) => {
            const progCount = programmes.filter(
              (p) => p.departmentId === dept.id
            ).length;
            return (
              <ListRow
                key={dept.id}
                title={dept.name}
                subtitle={`${progCount} ${progCount === 1 ? 'programme' : 'programmes'}`}
                onPress={() =>
                  router.push({
                    pathname: '/(student)/library/programmes',
                    params: {
                      departmentId: dept.id,
                      departmentName: dept.name,
                    },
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
});
