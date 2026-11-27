import React, { useCallback, useEffect, useState } from 'react';
import { useLocalSearchParams } from 'expo-router';
import { Alert, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ListRow } from '@/components/ui/ListRow';
import { PillChip } from '@/components/ui/PillChip';
import { ScreenState } from '@/components/ui/ScreenState';
import { TopPageHeader } from '@/components/ui/TopPageHeader';
import { useAuth } from '@/context/AuthContext';
import {
  fetchCourseMaterials,
  fetchCourses,
} from '@/services/repositoryService';
import { setMaterialVisibility } from '@/services/uploadService';
import { colors, spacing } from '@/theme/tokens';
import { typography } from '@/theme/typography';
import { Course, Material } from '@/types/models';
import { formatFileSize, formatMaterialType } from '@/utils/format';

export default function LecturerCoursesScreen() {
  const { profile } = useAuth();
  const params = useLocalSearchParams<{ courseId?: string }>();
  const [courses, setCourses] = useState<Course[]>([]);
  const [selectedCourseId, setSelectedCourseId] = useState('');
  const [materials, setMaterials] = useState<Material[]>([]);
  const [loading, setLoading] = useState(true);

  const loadCourses = useCallback(async () => {
    if (!profile?.uid) return;
    setLoading(true);
    try {
      const list = await fetchCourses({ lecturerUid: profile.uid });
      setCourses(list);
      const preferred =
        params.courseId && list.some((c) => c.id === params.courseId)
          ? params.courseId
          : list[0]?.id ?? '';
      setSelectedCourseId(preferred);
    } finally {
      setLoading(false);
    }
  }, [profile?.uid, params.courseId]);

  const loadMaterials = useCallback(async (cid: string) => {
    if (!cid) {
      setMaterials([]);
      return;
    }
    const list = await fetchCourseMaterials(cid, true);
    setMaterials(list);
  }, []);

  useEffect(() => {
    loadCourses();
  }, [loadCourses]);

  useEffect(() => {
    loadMaterials(selectedCourseId);
  }, [selectedCourseId, loadMaterials]);

  const handleToggleVisibility = (mat: Material) => {
    const nextStatus = mat.status === 'hidden' ? 'published' : 'hidden';
    Alert.alert(
      nextStatus === 'hidden' ? 'Hide material' : 'Publish material',
      `Set "${mat.title}" to ${nextStatus}?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Confirm',
          onPress: async () => {
            try {
              await setMaterialVisibility(mat.id, nextStatus);
              await loadMaterials(selectedCourseId);
            } catch (err) {
              Alert.alert(
                'Update failed',
                err instanceof Error ? err.message : 'Unable to update.'
              );
            }
          },
        },
      ]
    );
  };

  const handleDelete = (mat: Material) => {
    Alert.alert(
      'Delete material',
      `Remove "${mat.title}" from student view?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              await setMaterialVisibility(mat.id, 'removed');
              await loadMaterials(selectedCourseId);
            } catch (err) {
              Alert.alert(
                'Delete failed',
                err instanceof Error ? err.message : 'Unable to delete.'
              );
            }
          },
        },
      ]
    );
  };

  if (loading) {
    return <ScreenState mode="loading" title="Loading your courses..." />;
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <TopPageHeader eyebrow="LECTURER" title="My courses" />
      <ScrollView contentContainerStyle={styles.content}>
        {courses.length === 0 ? (
          <Text style={typography.caption}>
            No courses assigned to your account yet.
          </Text>
        ) : (
          <>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.chips}
            >
              {courses.map((c) => (
                <PillChip
                  key={c.id}
                  label={c.code}
                  selected={c.id === selectedCourseId}
                  onPress={() => setSelectedCourseId(c.id)}
                />
              ))}
            </ScrollView>

            {materials.length === 0 ? (
              <Text style={[typography.caption, styles.emptyText]}>
                No materials uploaded for this course yet.
              </Text>
            ) : (
              materials.map((mat) => {
                const isMine = mat.uploadedBy === profile?.uid;
                return (
                  <View key={mat.id} style={styles.matBlock}>
                    <ListRow
                      title={mat.title}
                      subtitle={`${formatMaterialType(mat.type)} · ${formatFileSize(mat.fileSize)} · ${mat.downloadCount ?? 0} downloads · ${mat.status}`}
                      actionLabel={
                        isMine
                          ? mat.status === 'hidden'
                            ? 'Publish'
                            : 'Hide'
                          : undefined
                      }
                      onActionPress={
                        isMine ? () => handleToggleVisibility(mat) : undefined
                      }
                      onPress={
                        isMine
                          ? () =>
                              Alert.alert(mat.title, 'Manage your upload', [
                                { text: 'Cancel', style: 'cancel' },
                                {
                                  text: mat.status === 'hidden' ? 'Publish' : 'Hide',
                                  onPress: () => handleToggleVisibility(mat),
                                },
                                {
                                  text: 'Delete',
                                  style: 'destructive',
                                  onPress: () => handleDelete(mat),
                                },
                              ])
                          : undefined
                      }
                    />
                  </View>
                );
              })
            )}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.white },
  content: { paddingHorizontal: spacing.xl, paddingBottom: spacing.xxxl },
  chips: {
    flexDirection: 'row',
    gap: spacing.sm,
    paddingBottom: spacing.lg,
  },
  emptyText: {
    paddingVertical: spacing.xl,
  },
  matBlock: {},
});
