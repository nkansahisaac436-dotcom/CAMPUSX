import React, { useCallback, useEffect, useState } from 'react';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { Alert, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { OfflineBadge } from '@/components/OfflineBadge';
import { Button } from '@/components/ui/Button';
import { ScreenState } from '@/components/ui/ScreenState';
import { TopPageHeader } from '@/components/ui/TopPageHeader';
import {
  downloadMaterialForOffline,
  getOfflineMaterial,
  OfflineMaterialRecord,
  openOfflineFile,
  removeOfflineMaterial,
  resolveDownloadStatus,
  saveLastStudied,
} from '@/services/offlineService';
import {
  fetchCourseById,
  fetchMaterialById,
} from '@/services/repositoryService';
import { colors, radii, spacing } from '@/theme/tokens';
import { fontFamilies, typography } from '@/theme/typography';
import { Course, Material } from '@/types/models';
import { formatFileSize, formatMaterialType } from '@/utils/format';

export default function MaterialDetailScreen() {
  const router = useRouter();
  const { materialId, courseId } = useLocalSearchParams<{
    materialId: string;
    courseId: string;
  }>();

  const [loading, setLoading] = useState(true);
  const [course, setCourse] = useState<Course | null>(null);
  const [material, setMaterial] = useState<Material | null>(null);
  const [offlineRecord, setOfflineRecord] =
    useState<OfflineMaterialRecord | null>(null);
  const [progress, setProgress] = useState<number | undefined>(undefined);
  const [downloadError, setDownloadError] = useState('');

  const loadData = useCallback(async () => {
    if (!materialId) return;
    try {
      const [mat, crs, off] = await Promise.all([
        fetchMaterialById(materialId),
        courseId ? fetchCourseById(courseId) : Promise.resolve(null),
        getOfflineMaterial(materialId),
      ]);
      setMaterial(mat);
      setCourse(crs);
      setOfflineRecord(off);
    } finally {
      setLoading(false);
    }
  }, [materialId, courseId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useFocusEffect(
    useCallback(() => {
      if (materialId) {
        getOfflineMaterial(materialId).then(setOfflineRecord);
      }
    }, [materialId])
  );

  if (loading) {
    return <ScreenState mode="loading" title="Loading material..." />;
  }

  if (!material) {
    return (
      <ScreenState
        mode="error"
        title="Material unavailable"
        message="This material could not be loaded offline or online."
        actionLabel="Go back"
        onAction={() => router.back()}
      />
    );
  }

  const dl = resolveDownloadStatus(material, offlineRecord, progress);

  const handleDownload = async () => {
    setDownloadError('');
    setProgress(0);
    try {
      const record = await downloadMaterialForOffline(
        material,
        { code: course?.code ?? '', title: course?.title ?? '' },
        (p) => setProgress(p)
      );
      setOfflineRecord(record);
    } catch (err) {
      setDownloadError(
        err instanceof Error
          ? err.message
          : 'Download interrupted. Tap retry when connected.'
      );
    } finally {
      setProgress(undefined);
    }
  };

  const handleOpenOffline = async () => {
    if (!offlineRecord) return;
    try {
      await saveLastStudied({
        materialId: material.id,
        courseId: material.courseId,
        courseCode: course?.code ?? '',
        courseTitle: course?.title ?? '',
        materialTitle: material.title,
        type: material.type,
        openedAt: new Date().toISOString(),
      });
      await openOfflineFile(offlineRecord.localUri, offlineRecord.mimeType);
    } catch (err) {
      Alert.alert(
        'Cannot open file',
        err instanceof Error ? err.message : 'Unable to open offline file.'
      );
    }
  };

  const handleRemoveOffline = () => {
    Alert.alert(
      'Remove offline copy',
      'Delete this downloaded file from your device storage?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: async () => {
            await removeOfflineMaterial(material.id);
            setOfflineRecord(null);
          },
        },
      ]
    );
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <TopPageHeader
        eyebrow={course ? `${course.code} · ${course.title}` : 'MATERIAL'}
        title={material.title}
        onBack={() => router.back()}
      />

      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.badgeRow}>
          <OfflineBadge state={dl.state} progress={dl.progress} />
        </View>

        <View style={styles.metaCard}>
          <View style={styles.metaRow}>
            <Text style={styles.metaLabel}>Type</Text>
            <Text style={styles.metaValue}>
              {formatMaterialType(material.type)}
            </Text>
          </View>
          <View style={styles.metaRow}>
            <Text style={styles.metaLabel}>File</Text>
            <Text style={styles.metaValue} numberOfLines={1}>
              {material.fileName}
            </Text>
          </View>
          <View style={styles.metaRow}>
            <Text style={styles.metaLabel}>Size</Text>
            <Text style={styles.metaValue}>{formatFileSize(material.fileSize)}</Text>
          </View>
          {material.uploadedByName ? (
            <View style={styles.metaRow}>
              <Text style={styles.metaLabel}>Uploaded by</Text>
              <Text style={styles.metaValue}>{material.uploadedByName}</Text>
            </View>
          ) : null}
          {material.year ? (
            <View style={styles.metaRow}>
              <Text style={styles.metaLabel}>Exam period</Text>
              <Text style={styles.metaValue}>
                {material.year} · Semester {material.semester ?? 1}
              </Text>
            </View>
          ) : null}
          <View style={[styles.metaRow, styles.metaRowLast]}>
            <Text style={styles.metaLabel}>Offline status</Text>
            <Text style={styles.metaValue}>
              {dl.state === 'saved'
                ? 'Ready in airplane mode'
                : dl.state === 'update_available'
                  ? 'Newer version available'
                  : dl.state === 'downloading'
                    ? `${Math.round(dl.progress * 100)}%`
                    : 'Requires download'}
            </Text>
          </View>
        </View>

        {dl.state === 'downloading' ? (
          <View style={styles.progressTrack}>
            <View
              style={[
                styles.progressFill,
                { width: `${Math.round(dl.progress * 100)}%` },
              ]}
            />
          </View>
        ) : null}

        {downloadError ? (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>{downloadError}</Text>
          </View>
        ) : null}

        {dl.state === 'saved' ? (
          <Button
            title="Open offline"
            onPress={handleOpenOffline}
            variant="navy"
            style={styles.primaryBtn}
          />
        ) : (
          <Button
            title={
              downloadError
                ? 'Retry download'
                : dl.state === 'update_available'
                  ? 'Download update'
                  : dl.state === 'downloading'
                    ? `Downloading (${Math.round(dl.progress * 100)}%)...`
                    : 'Download for offline'
            }
            onPress={handleDownload}
            loading={dl.state === 'downloading'}
            variant="navy"
            style={styles.primaryBtn}
          />
        )}

        {dl.state === 'update_available' && offlineRecord ? (
          <Button
            title="Open current offline copy"
            onPress={handleOpenOffline}
            variant="outline"
            style={styles.secondaryBtn}
          />
        ) : null}

        <Button
          title="Ask Sphere AI about this file"
          onPress={() =>
            router.push({
              pathname: '/(student)/sphere-ai',
              params: {
                courseId: material.courseId,
                materialId: material.id,
              },
            })
          }
          variant="gold"
          style={styles.secondaryBtn}
        />

        {offlineRecord ? (
          <Button
            title="Remove offline copy"
            onPress={handleRemoveOffline}
            variant="outline"
          />
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.white },
  content: { paddingHorizontal: spacing.xl, paddingBottom: spacing.xxxl },
  badgeRow: {
    marginBottom: spacing.lg,
  },
  metaCard: {
    backgroundColor: colors.surface,
    borderRadius: radii.card,
    borderWidth: 1,
    borderColor: colors.line,
    paddingHorizontal: spacing.lg,
    marginBottom: spacing.xl,
  },
  metaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
    gap: spacing.md,
  },
  metaRowLast: {
    borderBottomWidth: 0,
  },
  metaLabel: {
    ...typography.caption,
    color: colors.muted,
  },
  metaValue: {
    fontFamily: fontFamilies.medium,
    fontSize: 14,
    color: colors.ink,
    flexShrink: 1,
    textAlign: 'right',
  },
  progressTrack: {
    height: 6,
    backgroundColor: colors.line,
    borderRadius: radii.pill,
    overflow: 'hidden',
    marginBottom: spacing.lg,
  },
  progressFill: {
    height: '100%',
    backgroundColor: colors.gold,
  },
  errorBox: {
    backgroundColor: colors.errorBg,
    borderWidth: 1,
    borderColor: colors.error,
    borderRadius: radii.sm,
    padding: spacing.md,
    marginBottom: spacing.lg,
  },
  errorText: {
    ...typography.caption,
    color: colors.error,
  },
  primaryBtn: {
    marginBottom: spacing.md,
  },
  secondaryBtn: {
    marginBottom: spacing.md,
  },
});
