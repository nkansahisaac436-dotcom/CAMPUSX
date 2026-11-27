import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ListRow } from '@/components/ui/ListRow';
import { PillChip } from '@/components/ui/PillChip';
import { ScreenState } from '@/components/ui/ScreenState';
import { TopPageHeader } from '@/components/ui/TopPageHeader';
import {
  downloadMaterialForOffline,
  getOfflineMaterialsMap,
  OfflineMaterialRecord,
  openOfflineFile,
  resolveDownloadStatus,
  saveLastStudied,
} from '@/services/offlineService';
import {
  fetchCourseById,
  fetchCourseMaterials,
} from '@/services/repositoryService';
import { colors, spacing, touchTarget } from '@/theme/tokens';
import { fontFamilies, typography } from '@/theme/typography';
import { Course, Material } from '@/types/models';
import { formatFileSize, formatMaterialType } from '@/utils/format';

type MaterialTab = 'notes' | 'outlines' | 'past_questions';

const TABS: { key: MaterialTab; label: string }[] = [
  { key: 'notes', label: 'Lecture notes' },
  { key: 'outlines', label: 'Outlines' },
  { key: 'past_questions', label: 'Past questions' },
];

export default function CourseMaterialsScreen() {
  const router = useRouter();
  const { courseId, initialTab } = useLocalSearchParams<{
    courseId: string;
    initialTab?: MaterialTab;
  }>();

  const [tab, setTab] = useState<MaterialTab>(initialTab ?? 'notes');
  const [course, setCourse] = useState<Course | null>(null);
  const [materials, setMaterials] = useState<Material[]>([]);
  const [offlineMap, setOfflineMap] = useState<
    Record<string, OfflineMaterialRecord>
  >({});
  const [activeDownloads, setActiveDownloads] = useState<Record<string, number>>({});
  const [selectedYear, setSelectedYear] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);

  const loadAll = useCallback(async () => {
    if (!courseId) return;
    try {
      const [crs, mats, off] = await Promise.all([
        fetchCourseById(courseId),
        fetchCourseMaterials(courseId, false),
        getOfflineMaterialsMap(),
      ]);
      setCourse(crs);
      setMaterials(mats);
      setOfflineMap(off);
    } finally {
      setLoading(false);
    }
  }, [courseId]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  useFocusEffect(
    useCallback(() => {
      getOfflineMaterialsMap().then(setOfflineMap);
    }, [])
  );

  const vaultYears = useMemo(() => {
    const years = new Set<number>();
    materials.forEach((m) => {
      if (
        (m.type === 'past_question' || m.type === 'marking_guide') &&
        m.verified !== false &&
        typeof m.year === 'number'
      ) {
        years.add(m.year);
      }
    });
    return Array.from(years).sort((a, b) => b - a);
  }, [materials]);

  useEffect(() => {
    if (vaultYears.length > 0 && (selectedYear === null || !vaultYears.includes(selectedYear))) {
      setSelectedYear(vaultYears[0]);
    }
  }, [vaultYears, selectedYear]);

  const filteredItems = useMemo(() => {
    if (tab === 'notes') {
      return materials.filter(
        (m) => m.type === 'notes' || m.type === 'assignment'
      );
    }
    if (tab === 'outlines') {
      return materials.filter((m) => m.type === 'outline');
    }
    return materials.filter((m) => {
      const isVault =
        (m.type === 'past_question' || m.type === 'marking_guide') &&
        m.verified !== false;
      if (!isVault) return false;
      if (selectedYear !== null && m.year !== selectedYear) return false;
      return true;
    });
  }, [materials, tab, selectedYear]);

  const handleQuickAction = async (mat: Material) => {
    const existing = offlineMap[mat.id];
    const status = resolveDownloadStatus(mat, existing, activeDownloads[mat.id]);
    if (status.state === 'downloading') return;

    try {
      if (status.state === 'saved' && existing) {
        await saveLastStudied({
          materialId: mat.id,
          courseId: mat.courseId,
          courseCode: course?.code ?? '',
          courseTitle: course?.title ?? '',
          materialTitle: mat.title,
          type: mat.type,
          openedAt: new Date().toISOString(),
        });
        await openOfflineFile(existing.localUri, existing.mimeType);
        return;
      }

      setActiveDownloads((prev) => ({ ...prev, [mat.id]: 0 }));
      const record = await downloadMaterialForOffline(
        mat,
        { code: course?.code ?? '', title: course?.title ?? '' },
        (progress) => {
          setActiveDownloads((prev) => ({ ...prev, [mat.id]: progress }));
        }
      );
      setOfflineMap((prev) => ({ ...prev, [mat.id]: record }));

      if (tab === 'past_questions') {
        await saveLastStudied({
          materialId: mat.id,
          courseId: mat.courseId,
          courseCode: course?.code ?? '',
          courseTitle: course?.title ?? '',
          materialTitle: mat.title,
          type: mat.type,
          openedAt: new Date().toISOString(),
        });
        await openOfflineFile(record.localUri, record.mimeType);
      }
    } catch (err) {
      Alert.alert(
        'Action failed',
        err instanceof Error ? err.message : 'Unable to complete action.'
      );
    } finally {
      setActiveDownloads((prev) => {
        const next = { ...prev };
        delete next[mat.id];
        return next;
      });
    }
  };

  if (loading) {
    return <ScreenState mode="loading" title="Loading course materials..." />;
  }

  const headerEyebrow = course
    ? `${course.code} · ${course.title.toUpperCase()}`
    : 'COURSE MATERIALS';
  const headerTitle =
    tab === 'past_questions' ? 'The Vault' : course?.title ?? 'Materials';

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <TopPageHeader
        eyebrow={headerEyebrow}
        title={headerTitle}
        onBack={() => router.back()}
      />

      <View style={styles.tabBar}>
        {TABS.map((t) => {
          const active = tab === t.key;
          return (
            <Pressable
              key={t.key}
              onPress={() => setTab(t.key)}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              style={[styles.tabItem, active && styles.tabItemActive]}
            >
              <Text
                style={[styles.tabText, active && styles.tabTextActive]}
                numberOfLines={1}
              >
                {t.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        {tab === 'past_questions' && vaultYears.length > 0 ? (
          <View style={styles.yearRow}>
            {vaultYears.map((y) => (
              <PillChip
                key={y}
                label={String(y)}
                selected={selectedYear === y}
                onPress={() => setSelectedYear(y)}
              />
            ))}
          </View>
        ) : null}

        {filteredItems.length === 0 ? (
          <Text style={styles.emptyText}>
            {tab === 'past_questions'
              ? 'No verified past questions or marking guides available yet.'
              : 'No materials published in this section yet.'}
          </Text>
        ) : (
          filteredItems.map((mat) => {
            const dl = resolveDownloadStatus(
              mat,
              offlineMap[mat.id],
              activeDownloads[mat.id]
            );

            const actionLabel =
              dl.state === 'downloading'
                ? `${Math.round(dl.progress * 100)}%`
                : tab === 'past_questions'
                  ? 'Open'
                  : dl.state === 'saved'
                    ? 'Saved'
                    : dl.state === 'update_available'
                      ? 'Update'
                      : 'Download';

            const rowTitle =
              tab === 'past_questions'
                ? `${mat.year ?? ''} · Semester ${mat.semester ?? 1}`
                : mat.title;

            const rowSubtitle =
              tab === 'past_questions'
                ? mat.type === 'marking_guide'
                  ? `Marking guide · Verified · ${mat.title}`
                  : `End of semester exam · Verified · ${mat.title}`
                : `${formatMaterialType(mat.type)} · ${formatFileSize(mat.fileSize)}${
                    mat.uploadedByName ? ` · ${mat.uploadedByName}` : ''
                  }`;

            return (
              <ListRow
                key={mat.id}
                title={rowTitle}
                subtitle={rowSubtitle}
                actionLabel={actionLabel}
                actionSelected={dl.state === 'saved'}
                onActionPress={() => handleQuickAction(mat)}
                onPress={() =>
                  router.push({
                    pathname: '/(student)/library/material-detail',
                    params: { materialId: mat.id, courseId: mat.courseId },
                  })
                }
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
  tabBar: {
    flexDirection: 'row',
    paddingHorizontal: spacing.xl,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
    gap: spacing.xl,
  },
  tabItem: {
    minHeight: touchTarget.minHeight,
    justifyContent: 'center',
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  tabItemActive: {
    borderBottomColor: colors.gold,
  },
  tabText: {
    fontFamily: fontFamilies.medium,
    fontSize: 13,
    color: colors.muted,
  },
  tabTextActive: {
    fontFamily: fontFamilies.bold,
    color: colors.navy,
  },
  content: {
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.md,
    paddingBottom: spacing.xxxl,
  },
  yearRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    marginTop: spacing.xs,
    marginBottom: spacing.md,
  },
  emptyText: {
    ...typography.caption,
    paddingVertical: spacing.xxl,
  },
});
