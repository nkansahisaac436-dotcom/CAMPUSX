import React, { useCallback, useState } from 'react';
import { useFocusEffect, useRouter } from 'expo-router';
import { Alert, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ListRow } from '@/components/ui/ListRow';
import { TopPageHeader } from '@/components/ui/TopPageHeader';
import {
  getOfflineMaterialsList,
  getTotalOfflineStorageBytes,
  OfflineMaterialRecord,
  openOfflineFile,
  removeOfflineMaterial,
  saveLastStudied,
} from '@/services/offlineService';
import { colors, radii, spacing } from '@/theme/tokens';
import { fontFamilies, typography } from '@/theme/typography';
import { formatFileSize, formatMaterialType } from '@/utils/format';

export default function SavedScreen() {
  const router = useRouter();
  const [items, setItems] = useState<OfflineMaterialRecord[]>([]);
  const [totalBytes, setTotalBytes] = useState(0);

  const loadOffline = useCallback(async () => {
    const [list, bytes] = await Promise.all([
      getOfflineMaterialsList(),
      getTotalOfflineStorageBytes(),
    ]);
    setItems(list);
    setTotalBytes(bytes);
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadOffline();
    }, [loadOffline])
  );

  const handleOpen = async (item: OfflineMaterialRecord) => {
    try {
      await saveLastStudied({
        materialId: item.materialId,
        courseId: item.courseId,
        courseCode: item.courseCode,
        courseTitle: item.courseTitle,
        materialTitle: item.title,
        type: item.type,
        openedAt: new Date().toISOString(),
      });
      await openOfflineFile(item.localUri, item.mimeType);
    } catch (err) {
      Alert.alert(
        'Cannot open file',
        err instanceof Error ? err.message : 'Unable to open offline file.'
      );
    }
  };

  const handleRemove = (item: OfflineMaterialRecord) => {
    Alert.alert(
      'Remove saved file',
      `Remove "${item.title}" from offline storage?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: async () => {
            await removeOfflineMaterial(item.materialId);
            await loadOffline();
          },
        },
      ]
    );
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <TopPageHeader eyebrow="OFFLINE LIBRARY" title="Saved" />

      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.storageCard}>
          <Text style={styles.storageLabel}>Offline storage used</Text>
          <Text style={styles.storageValue}>{formatFileSize(totalBytes)}</Text>
          <Text style={styles.storageSub}>
            {items.length} {items.length === 1 ? 'file' : 'files'} available in airplane mode
          </Text>
        </View>

        {items.length === 0 ? (
          <Text style={typography.caption}>
            No files saved offline yet. Open any course in Library and tap Download.
          </Text>
        ) : (
          items.map((item) => (
            <ListRow
              key={item.materialId}
              title={item.title}
              subtitle={`${item.courseCode ? `${item.courseCode} · ` : ''}${formatMaterialType(item.type)} · ${formatFileSize(item.fileSize)}`}
              actionLabel="Open"
              onActionPress={() => handleOpen(item)}
              onPress={() =>
                Alert.alert(item.title, 'Offline file options', [
                  { text: 'Cancel', style: 'cancel' },
                  { text: 'Open offline', onPress: () => handleOpen(item) },
                  {
                    text: 'View details',
                    onPress: () =>
                      router.push({
                        pathname: '/(student)/library/material-detail',
                        params: {
                          materialId: item.materialId,
                          courseId: item.courseId,
                        },
                      }),
                  },
                  {
                    text: 'Remove from device',
                    style: 'destructive',
                    onPress: () => handleRemove(item),
                  },
                ])
              }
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
  storageCard: {
    backgroundColor: colors.navy,
    borderRadius: radii.card,
    padding: spacing.xl,
    marginBottom: spacing.xl,
  },
  storageLabel: {
    fontFamily: fontFamilies.regular,
    fontSize: 12,
    color: colors.surface,
    opacity: 0.9,
  },
  storageValue: {
    fontFamily: fontFamilies.bold,
    fontSize: 26,
    color: colors.white,
    marginTop: 4,
  },
  storageSub: {
    fontFamily: fontFamilies.regular,
    fontSize: 12,
    color: colors.surface,
    opacity: 0.85,
    marginTop: 4,
  },
});
