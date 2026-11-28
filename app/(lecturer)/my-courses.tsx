import React, { useCallback, useEffect, useState } from 'react';
import { useLocalSearchParams } from 'expo-router';
import { Alert, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  StructureFormModal,
} from '@/components/StructureFormModal';
import { Button } from '@/components/ui/Button';
import { ListRow } from '@/components/ui/ListRow';
import { PillChip } from '@/components/ui/PillChip';
import { ScreenState } from '@/components/ui/ScreenState';
import { TopPageHeader } from '@/components/ui/TopPageHeader';
import { useAuth } from '@/context/AuthContext';
import {
  fetchCourseMaterials,
  fetchCourses,
  fetchDepartments,
  fetchFaculties,
  fetchProgrammes,
} from '@/services/repositoryService';
import { setMaterialVisibility } from '@/services/uploadService';
import { colors, radii, spacing } from '@/theme/tokens';
import { typography } from '@/theme/typography';
import {
  Course,
  Department,
  Faculty,
  Material,
  Programme,
} from '@/types/models';
import { formatFileSize, formatMaterialType } from '@/utils/format';

export default function LecturerCoursesScreen() {
  const { profile } = useAuth();
  const params = useLocalSearchParams<{ courseId?: string }>();
  const [faculties, setFaculties] = useState<Faculty[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [programmes, setProgrammes] = useState<Programme[]>([]);
  const [allCourses, setAllCourses] = useState<Course[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [selectedCourseId, setSelectedCourseId] = useState('');
  const [materials, setMaterials] = useState<Material[]>([]);
  const [loading, setLoading] = useState(true);

  const [modalKind, setModalKind] = useState<'programme' | 'course' | null>(null);
  const [editingItem, setEditingItem] = useState<Programme | Course | null>(null);

  const loadCourses = useCallback(async () => {
    if (!profile?.uid) return;
    setLoading(true);
    try {
      const [facs, depts, progs, myCrs, everyCrs] = await Promise.all([
        fetchFaculties(),
        fetchDepartments(),
        fetchProgrammes(),
        fetchCourses({ lecturerUid: profile.uid }),
        fetchCourses(),
      ]);
      setFaculties(facs);
      setDepartments(depts);
      setProgrammes(progs);
      setCourses(myCrs);
      setAllCourses(everyCrs);

      const preferred =
        params.courseId && myCrs.some((c) => c.id === params.courseId)
          ? params.courseId
          : myCrs[0]?.id ?? '';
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
    Alert.alert('Delete material', `Remove "${mat.title}" from student view?`, [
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
    ]);
  };

  const openAdd = (kind: 'programme' | 'course') => {
    if (faculties.length === 0 || departments.length === 0) {
      Alert.alert(
        'Structure unavailable',
        'No faculties or departments yet. Please contact the Admin.'
      );
      return;
    }
    setEditingItem(null);
    setModalKind(kind);
  };

  if (loading) {
    return <ScreenState mode="loading" title="Loading your courses..." />;
  }

  const selectedCourse = courses.find((c) => c.id === selectedCourseId);
  const myCreatedProgrammes = programmes.filter(
    (p) => p.createdBy === profile?.uid
  );

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <TopPageHeader eyebrow="LECTURER" title="My courses" />
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.addPromptBox}>
          <Text style={typography.caption}>
            Programme or course not listed? Add it
          </Text>
          <View style={styles.addRow}>
            <Button
              title="Add programme"
              onPress={() => openAdd('programme')}
              variant="outline"
              style={styles.halfBtn}
            />
            <Button
              title="Add course"
              onPress={() => openAdd('course')}
              variant="outline"
              style={styles.halfBtn}
            />
          </View>
        </View>

        {courses.length === 0 ? (
          <Text style={styles.emptyText}>
            No courses assigned to your account yet. Add a course above or wait for an administrator assignment.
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

            {selectedCourse && selectedCourse.createdBy === profile?.uid ? (
              <View style={styles.createdMetaRow}>
                <Text style={typography.small}>
                  You created this course
                  {selectedCourse.removalRequestedAt ? ' · Removal requested' : ''}
                </Text>
                <Button
                  title="Edit course"
                  onPress={() => {
                    setEditingItem(selectedCourse);
                    setModalKind('course');
                  }}
                  variant="outline"
                  style={styles.editCourseBtn}
                />
              </View>
            ) : null}

            {materials.length === 0 ? (
              <Text style={styles.emptyText}>
                No materials uploaded for this course yet.
              </Text>
            ) : (
              materials.map((mat) => {
                const isMine = mat.uploadedBy === profile?.uid;
                return (
                  <View key={mat.id}>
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

        {myCreatedProgrammes.length > 0 ? (
          <View style={styles.createdSection}>
            <Text style={[typography.eyebrow, styles.sectionEyebrow]}>
              PROGRAMMES YOU ADDED
            </Text>
            {myCreatedProgrammes.map((prog) => (
              <ListRow
                key={prog.id}
                title={prog.name}
                subtitle={
                  prog.removalRequestedAt
                    ? 'Removal requested'
                    : `${prog.durationLevels ?? 4} levels`
                }
                actionLabel="Edit"
                onActionPress={() => {
                  setEditingItem(prog);
                  setModalKind('programme');
                }}
              />
            ))}
          </View>
        ) : null}
      </ScrollView>

      {modalKind ? (
        <StructureFormModal
          visible
          kind={modalKind}
          userRole="lecturer"
          currentUid={profile?.uid ?? ''}
          faculties={faculties}
          departments={departments}
          programmes={programmes}
          courses={allCourses}
          editingItem={editingItem}
          onClose={() => {
            setModalKind(null);
            setEditingItem(null);
          }}
          onSaved={async (res) => {
            await loadCourses();
            if (res.kind === 'course') {
              setSelectedCourseId(res.id);
            }
          }}
        />
      ) : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.white },
  content: { paddingHorizontal: spacing.xl, paddingBottom: spacing.xxxl },
  addPromptBox: {
    backgroundColor: colors.surface,
    borderRadius: radii.card,
    padding: spacing.md,
    marginBottom: spacing.lg,
  },
  addRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
  halfBtn: {
    flex: 1,
    minHeight: 44,
  },
  chips: {
    flexDirection: 'row',
    gap: spacing.sm,
    paddingBottom: spacing.md,
  },
  createdMetaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
    marginBottom: spacing.xs,
    gap: spacing.md,
  },
  editCourseBtn: {
    minHeight: 38,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  emptyText: {
    ...typography.caption,
    paddingVertical: spacing.xl,
  },
  createdSection: {
    marginTop: spacing.xxl,
  },
  sectionEyebrow: {
    marginBottom: spacing.xs,
  },
});
