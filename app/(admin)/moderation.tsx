import React, { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'expo-router';
import { Alert, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button } from '@/components/ui/Button';
import { ScreenState } from '@/components/ui/ScreenState';
import { TopPageHeader } from '@/components/ui/TopPageHeader';
import {
  fetchModerationQueue,
  moderateMaterialRemote,
} from '@/services/adminToolsService';
import { colors, radii, spacing } from '@/theme/tokens';
import { typography } from '@/theme/typography';
import { Material } from '@/types/models';
import { formatFileSize, formatMaterialType } from '@/utils/format';

export default function AdminModerationScreen() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [items, setItems] = useState<Material[]>([]);
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadQueue = useCallback(async () => {
    setLoading(true);
    try {
      const list = await fetchModerationQueue();
      setItems(list);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadQueue();
  }, [loadQueue]);

  const handleDecision = (
    material: Material,
    decision: 'approve' | 'reject' | 'remove'
  ) => {
    Alert.alert(
      `${decision.charAt(0).toUpperCase() + decision.slice(1)} material`,
      `Apply "${decision}" to "${material.title}"?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Confirm',
          style: decision === 'approve' ? 'default' : 'destructive',
          onPress: async () => {
            setBusyId(material.id);
            try {
              await moderateMaterialRemote(material.id, decision);
              await loadQueue();
            } catch (err) {
              Alert.alert(
                'Moderation failed',
                err instanceof Error ? err.message : 'Unable to moderate.'
              );
            } finally {
              setBusyId(null);
            }
          },
        },
      ]
    );
  };

  if (loading) {
    return <ScreenState mode="loading" title="Loading moderation queue..." />;
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <TopPageHeader
        eyebrow="ADMINISTRATION"
        title="Moderation"
        onBack={() => router.back()}
      />

      <ScrollView contentContainerStyle={styles.content}>
        {items.length === 0 ? (
          <Text style={typography.caption}>
            All uploaded materials have been reviewed.
          </Text>
        ) : (
          items.map((mat) => {
            const busy = busyId === mat.id;
            return (
              <View key={mat.id} style={styles.card}>
                <Text style={typography.eyebrow}>
                  {formatMaterialType(mat.type).toUpperCase()} · {mat.status.toUpperCase()}
                </Text>
                <Text style={[typography.title, styles.title]}>{mat.title}</Text>
                <Text style={typography.caption}>
                  {mat.fileName} · {formatFileSize(mat.fileSize)}
                </Text>
                <Text style={typography.caption}>
                  Uploaded by: {mat.uploadedByName || mat.uploadedBy}
                </Text>

                <View style={styles.actions}>
                  <Button
                    title="Remove"
                    onPress={() => handleDecision(mat, 'remove')}
                    disabled={busy}
                    variant="outline"
                    style={styles.btn}
                  />
                  <Button
                    title="Approve"
                    onPress={() => handleDecision(mat, 'approve')}
                    loading={busy}
                    variant="navy"
                    style={styles.btn}
                  />
                </View>
              </View>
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
  card: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radii.card,
    padding: spacing.lg,
    marginBottom: spacing.md,
  },
  title: {
    marginTop: 4,
    marginBottom: 4,
  },
  actions: {
    flexDirection: 'row',
    gap: spacing.md,
    marginTop: spacing.md,
  },
  btn: {
    flex: 1,
  },
});
