import React, { useEffect, useState } from 'react';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { ScrollView, StyleSheet, Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ListRow } from '@/components/ui/ListRow';
import { ScreenState } from '@/components/ui/ScreenState';
import { TopPageHeader } from '@/components/ui/TopPageHeader';
import { fetchProgrammes } from '@/services/repositoryService';
import { colors, spacing } from '@/theme/tokens';
import { typography } from '@/theme/typography';
import { Programme } from '@/types/models';

export default function LibraryProgrammesScreen() {
  const router = useRouter();
  const { departmentId, departmentName } = useLocalSearchParams<{
    departmentId: string;
    departmentName?: string;
  }>();

  const [loading, setLoading] = useState(true);
  const [programmes, setProgrammes] = useState<Programme[]>([]);

  useEffect(() => {
    let active = true;
    (async () => {
      setLoading(true);
      try {
        const progs = await fetchProgrammes(departmentId);
        if (active) setProgrammes(progs);
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [departmentId]);

  if (loading) {
    return <ScreenState mode="loading" title="Loading programmes..." />;
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <TopPageHeader
        eyebrow={(departmentName ?? 'DEPARTMENT').toUpperCase()}
        title="Programmes"
        onBack={() => router.back()}
      />
      <ScrollView contentContainerStyle={styles.content}>
        {programmes.length === 0 ? (
          <Text style={typography.caption}>
            No programmes listed under this department yet.
          </Text>
        ) : (
          programmes.map((prog) => (
            <ListRow
              key={prog.id}
              title={prog.name}
              subtitle={`${prog.durationLevels ?? 4} levels (100–${(prog.durationLevels ?? 4) * 100})`}
              onPress={() =>
                router.push({
                  pathname: '/(student)/library/level-semester',
                  params: {
                    programmeId: prog.id,
                    programmeName: prog.name,
                  },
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
