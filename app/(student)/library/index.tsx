import React, { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'expo-router';
import { ScrollView, StyleSheet, Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ListRow } from '@/components/ui/ListRow';
import { ScreenState } from '@/components/ui/ScreenState';
import { TopPageHeader } from '@/components/ui/TopPageHeader';
import { fetchDepartments, fetchFaculties } from '@/services/repositoryService';
import { colors, spacing } from '@/theme/tokens';
import { typography } from '@/theme/typography';
import { Department, Faculty } from '@/types/models';

export default function LibraryFacultiesScreen() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [faculties, setFaculties] = useState<Faculty[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [facs, depts] = await Promise.all([
        fetchFaculties(),
        fetchDepartments(),
      ]);
      setFaculties(facs);
      setDepartments(depts);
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

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <TopPageHeader eyebrow="LIBRARY" title="Faculties" />
      <ScrollView contentContainerStyle={styles.content}>
        {faculties.length === 0 ? (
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
});
