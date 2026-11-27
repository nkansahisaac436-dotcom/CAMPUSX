import React, { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button } from '@/components/ui/Button';
import { ListRow } from '@/components/ui/ListRow';
import { PillChip } from '@/components/ui/PillChip';
import { ScreenState } from '@/components/ui/ScreenState';
import { SelectField } from '@/components/ui/SelectField';
import { TopPageHeader } from '@/components/ui/TopPageHeader';
import { UnderlinedInput } from '@/components/ui/UnderlinedInput';
import {
  fetchActiveLecturers,
  upsertCourseRemote,
  upsertDepartmentRemote,
  upsertFacultyRemote,
  upsertProgrammeRemote,
} from '@/services/adminStructureService';
import {
  fetchCourses,
  fetchDepartments,
  fetchFaculties,
  fetchProgrammes,
} from '@/services/repositoryService';
import { colors, radii, spacing, touchTarget } from '@/theme/tokens';
import { fontFamilies, typography } from '@/theme/typography';
import {
  AcademicLevel,
  Course,
  Department,
  Faculty,
  Programme,
  SemesterNumber,
  UserProfile,
} from '@/types/models';

type StructureTab = 'faculties' | 'departments' | 'programmes' | 'courses';

const TABS: { key: StructureTab; label: string }[] = [
  { key: 'faculties', label: 'Faculties' },
  { key: 'departments', label: 'Departments' },
  { key: 'programmes', label: 'Programmes' },
  { key: 'courses', label: 'Courses' },
];

const LEVELS: AcademicLevel[] = [100, 200, 300, 400];
const SEMESTERS: SemesterNumber[] = [1, 2];

export default function AdminStructureScreen() {
  const [tab, setTab] = useState<StructureTab>('faculties');
  const [loading, setLoading] = useState(true);
  const [faculties, setFaculties] = useState<Faculty[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [programmes, setProgrammes] = useState<Programme[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [lecturers, setLecturers] = useState<UserProfile[]>([]);

  // Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | undefined>(undefined);
  const [nameInput, setNameInput] = useState('');
  const [codeInput, setCodeInput] = useState('');
  const [selectedFacultyId, setSelectedFacultyId] = useState('');
  const [selectedDepartmentId, setSelectedDepartmentId] = useState('');
  const [selectedProgrammeId, setSelectedProgrammeId] = useState('');
  const [levelInput, setLevelInput] = useState<AcademicLevel>(100);
  const [semesterInput, setSemesterInput] = useState<SemesterNumber>(1);
  const [durationLevels, setDurationLevels] = useState(4);
  const [selectedLecturerIds, setSelectedLecturerIds] = useState<string[]>([]);
  const [activeInput, setActiveInput] = useState(true);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [facs, depts, progs, crs, lecs] = await Promise.all([
        fetchFaculties(true),
        fetchDepartments(undefined, true),
        fetchProgrammes(undefined, true),
        fetchCourses({ includeInactive: true }),
        fetchActiveLecturers(),
      ]);
      setFaculties(facs);
      setDepartments(depts);
      setProgrammes(progs);
      setCourses(crs);
      setLecturers(lecs);
    } catch (err) {
      Alert.alert(
        'Load failed',
        err instanceof Error ? err.message : 'Could not load structure.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const openCreateModal = () => {
    setEditingId(undefined);
    setNameInput('');
    setCodeInput('');
    setSelectedFacultyId(faculties[0]?.id ?? '');
    const firstDept = departments.find((d) => d.facultyId === faculties[0]?.id);
    setSelectedDepartmentId(firstDept?.id ?? '');
    const firstProg = programmes.find((p) => p.departmentId === firstDept?.id);
    setSelectedProgrammeId(firstProg?.id ?? '');
    setLevelInput(100);
    setSemesterInput(1);
    setDurationLevels(4);
    setSelectedLecturerIds([]);
    setActiveInput(true);
    setFormError('');
    setModalOpen(true);
  };

  const openEditFaculty = (item: Faculty) => {
    setEditingId(item.id);
    setNameInput(item.name);
    setActiveInput(item.active !== false);
    setFormError('');
    setModalOpen(true);
  };

  const openEditDepartment = (item: Department) => {
    setEditingId(item.id);
    setNameInput(item.name);
    setSelectedFacultyId(item.facultyId);
    setActiveInput(item.active !== false);
    setFormError('');
    setModalOpen(true);
  };

  const openEditProgramme = (item: Programme) => {
    setEditingId(item.id);
    setNameInput(item.name);
    setSelectedFacultyId(item.facultyId);
    setSelectedDepartmentId(item.departmentId);
    setDurationLevels(item.durationLevels || 4);
    setActiveInput(item.active !== false);
    setFormError('');
    setModalOpen(true);
  };

  const openEditCourse = (item: Course) => {
    setEditingId(item.id);
    setCodeInput(item.code);
    setNameInput(item.title);
    setSelectedFacultyId(item.facultyId);
    setSelectedDepartmentId(item.departmentId);
    setSelectedProgrammeId(item.programmeId);
    setLevelInput(item.level);
    setSemesterInput(item.semester);
    setSelectedLecturerIds(item.lecturerIds ?? []);
    setActiveInput(item.active !== false);
    setFormError('');
    setModalOpen(true);
  };

  const toggleLecturer = (uid: string) => {
    setSelectedLecturerIds((prev) =>
      prev.includes(uid) ? prev.filter((id) => id !== uid) : [...prev, uid]
    );
  };

  const handleSave = async () => {
    setFormError('');
    setSaving(true);
    try {
      if (tab === 'faculties') {
        await upsertFacultyRemote({
          id: editingId,
          name: nameInput,
          active: activeInput,
        });
      } else if (tab === 'departments') {
        await upsertDepartmentRemote({
          id: editingId,
          facultyId: selectedFacultyId,
          name: nameInput,
          active: activeInput,
        });
      } else if (tab === 'programmes') {
        await upsertProgrammeRemote({
          id: editingId,
          facultyId: selectedFacultyId,
          departmentId: selectedDepartmentId,
          name: nameInput,
          durationLevels,
          active: activeInput,
        });
      } else {
        await upsertCourseRemote({
          id: editingId,
          facultyId: selectedFacultyId,
          departmentId: selectedDepartmentId,
          programmeId: selectedProgrammeId,
          code: codeInput,
          title: nameInput,
          level: levelInput,
          semester: semesterInput,
          lecturerIds: selectedLecturerIds,
          active: activeInput,
        });
      }
      setModalOpen(false);
      await loadAll();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to save item.');
    } finally {
      setSaving(false);
    }
  };

  const filteredDepartments = departments.filter(
    (d) => d.facultyId === selectedFacultyId
  );
  const filteredProgrammes = programmes.filter(
    (p) => p.departmentId === selectedDepartmentId
  );

  const ctaLabel =
    tab === 'faculties'
      ? 'Add faculty'
      : tab === 'departments'
        ? 'Add department'
        : tab === 'programmes'
          ? 'Add programme'
          : 'Add course';

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <TopPageHeader eyebrow="ADMIN ONLY" title="Structure" />

      <View style={styles.tabBar}>
        {TABS.map((item) => {
          const active = tab === item.key;
          return (
            <Pressable
              key={item.key}
              onPress={() => setTab(item.key)}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              style={[styles.tabItem, active && styles.tabItemActive]}
            >
              <Text
                style={[styles.tabText, active && styles.tabTextActive]}
                numberOfLines={1}
              >
                {item.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {loading ? (
        <ScreenState mode="loading" title="Loading structure..." />
      ) : (
        <ScrollView contentContainerStyle={styles.scrollContent}>
          {tab === 'faculties' &&
            (faculties.length === 0 ? (
              <Text style={styles.emptyMsg}>
                No faculties created yet. Add your first faculty below.
              </Text>
            ) : (
              faculties.map((f) => {
                const deptCount = departments.filter((d) => d.facultyId === f.id).length;
                return (
                  <ListRow
                    key={f.id}
                    title={f.active === false ? `${f.name} (Archived)` : f.name}
                    subtitle={`${deptCount} ${deptCount === 1 ? 'department' : 'departments'}`}
                    onPress={() => openEditFaculty(f)}
                    showChevron
                  />
                );
              })
            ))}

          {tab === 'departments' &&
            (departments.length === 0 ? (
              <Text style={styles.emptyMsg}>
                No departments yet. Create a faculty first, then add departments.
              </Text>
            ) : (
              departments.map((d) => {
                const fac = faculties.find((f) => f.id === d.facultyId);
                const progCount = programmes.filter((p) => p.departmentId === d.id).length;
                return (
                  <ListRow
                    key={d.id}
                    title={d.active === false ? `${d.name} (Archived)` : d.name}
                    subtitle={`${fac?.name ?? 'Faculty'} · ${progCount} ${progCount === 1 ? 'programme' : 'programmes'}`}
                    onPress={() => openEditDepartment(d)}
                    showChevron
                  />
                );
              })
            ))}

          {tab === 'programmes' &&
            (programmes.length === 0 ? (
              <Text style={styles.emptyMsg}>No programmes yet.</Text>
            ) : (
              programmes.map((p) => {
                const dept = departments.find((d) => d.id === p.departmentId);
                return (
                  <ListRow
                    key={p.id}
                    title={p.active === false ? `${p.name} (Archived)` : p.name}
                    subtitle={`${dept?.name ?? 'Department'} · ${p.durationLevels ?? 4} levels`}
                    onPress={() => openEditProgramme(p)}
                    showChevron
                  />
                );
              })
            ))}

          {tab === 'courses' &&
            (courses.length === 0 ? (
              <Text style={styles.emptyMsg}>No courses created yet.</Text>
            ) : (
              courses.map((c) => {
                const lecCount = c.lecturerIds?.length ?? 0;
                return (
                  <ListRow
                    key={c.id}
                    title={`${c.code} · ${c.title}${c.active === false ? ' (Archived)' : ''}`}
                    subtitle={`Level ${c.level} · Sem ${c.semester} · ${lecCount} ${lecCount === 1 ? 'lecturer' : 'lecturers'}`}
                    onPress={() => openEditCourse(c)}
                    showChevron
                  />
                );
              })
            ))}

          <Button
            title={ctaLabel}
            onPress={openCreateModal}
            variant="gold"
            style={styles.ctaButton}
          />
        </ScrollView>
      )}

      <Modal
        visible={modalOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setModalOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={typography.eyebrow}>
              {editingId ? 'EDIT STRUCTURE' : 'CREATE STRUCTURE'}
            </Text>
            <Text style={[typography.h2, styles.modalTitle]}>
              {editingId ? `Edit ${tab.slice(0, -1)}` : ctaLabel}
            </Text>

            <ScrollView style={styles.modalScroll} keyboardShouldPersistTaps="handled">
              {formError ? (
                <View style={styles.errorBox}>
                  <Text style={styles.errorText}>{formError}</Text>
                </View>
              ) : null}

              {tab !== 'faculties' ? (
                <SelectField
                  label="Faculty"
                  placeholder="Select faculty"
                  options={faculties.map((f) => ({ value: f.id, label: f.name }))}
                  value={selectedFacultyId}
                  onChange={(fid) => {
                    setSelectedFacultyId(fid);
                    const nextDept = departments.find((d) => d.facultyId === fid);
                    setSelectedDepartmentId(nextDept?.id ?? '');
                    const nextProg = programmes.find(
                      (p) => p.departmentId === nextDept?.id
                    );
                    setSelectedProgrammeId(nextProg?.id ?? '');
                  }}
                />
              ) : null}

              {(tab === 'programmes' || tab === 'courses') ? (
                <SelectField
                  label="Department"
                  placeholder="Select department"
                  options={filteredDepartments.map((d) => ({
                    value: d.id,
                    label: d.name,
                  }))}
                  value={selectedDepartmentId}
                  onChange={(did) => {
                    setSelectedDepartmentId(did);
                    const nextProg = programmes.find((p) => p.departmentId === did);
                    setSelectedProgrammeId(nextProg?.id ?? '');
                  }}
                />
              ) : null}

              {tab === 'courses' ? (
                <>
                  <SelectField
                    label="Programme"
                    placeholder="Select programme"
                    options={filteredProgrammes.map((p) => ({
                      value: p.id,
                      label: p.name,
                    }))}
                    value={selectedProgrammeId}
                    onChange={setSelectedProgrammeId}
                  />
                  <UnderlinedInput
                    label="Course code"
                    placeholder="e.g. ITC 401"
                    value={codeInput}
                    onChangeText={setCodeInput}
                    autoCapitalize="characters"
                  />
                </>
              ) : null}

              <UnderlinedInput
                label={tab === 'courses' ? 'Course title' : 'Name'}
                placeholder={
                  tab === 'faculties'
                    ? 'e.g. Science & Technology'
                    : tab === 'departments'
                      ? 'e.g. Information Technology'
                      : tab === 'programmes'
                        ? 'e.g. BSc Information Technology'
                        : 'e.g. Software Engineering'
                }
                value={nameInput}
                onChangeText={setNameInput}
              />

              {tab === 'programmes' ? (
                <View style={styles.chipSection}>
                  <Text style={typography.label}>Duration (levels)</Text>
                  <View style={styles.chipRow}>
                    {[2, 3, 4].map((dur) => (
                      <PillChip
                        key={dur}
                        label={`${dur} years`}
                        selected={durationLevels === dur}
                        onPress={() => setDurationLevels(dur)}
                      />
                    ))}
                  </View>
                </View>
              ) : null}

              {tab === 'courses' ? (
                <>
                  <View style={styles.chipSection}>
                    <Text style={typography.label}>Level</Text>
                    <View style={styles.chipRow}>
                      {LEVELS.map((lvl) => (
                        <PillChip
                          key={lvl}
                          label={String(lvl)}
                          selected={levelInput === lvl}
                          onPress={() => setLevelInput(lvl)}
                        />
                      ))}
                    </View>
                  </View>

                  <View style={styles.chipSection}>
                    <Text style={typography.label}>Semester</Text>
                    <View style={styles.chipRow}>
                      {SEMESTERS.map((sem) => (
                        <PillChip
                          key={sem}
                          label={`Semester ${sem}`}
                          selected={semesterInput === sem}
                          onPress={() => setSemesterInput(sem)}
                        />
                      ))}
                    </View>
                  </View>

                  <View style={styles.chipSection}>
                    <Text style={typography.label}>Assign lecturers</Text>
                    {lecturers.length === 0 ? (
                      <Text style={typography.caption}>
                        No active lecturers available yet.
                      </Text>
                    ) : (
                      <View style={styles.chipRow}>
                        {lecturers.map((lec) => (
                          <PillChip
                            key={lec.uid}
                            label={lec.fullName}
                            selected={selectedLecturerIds.includes(lec.uid)}
                            onPress={() => toggleLecturer(lec.uid)}
                          />
                        ))}
                      </View>
                    )}
                  </View>
                </>
              ) : null}

              {editingId ? (
                <View style={styles.chipSection}>
                  <Text style={typography.label}>Status</Text>
                  <View style={styles.chipRow}>
                    <PillChip
                      label="Active"
                      selected={activeInput}
                      onPress={() => setActiveInput(true)}
                    />
                    <PillChip
                      label="Archived"
                      selected={!activeInput}
                      onPress={() => setActiveInput(false)}
                    />
                  </View>
                </View>
              ) : null}
            </ScrollView>

            <View style={styles.modalActions}>
              <Button
                title="Cancel"
                onPress={() => setModalOpen(false)}
                variant="outline"
                style={styles.halfBtn}
              />
              <Button
                title="Save"
                onPress={handleSave}
                loading={saving}
                variant="navy"
                style={styles.halfBtn}
              />
            </View>
          </View>
        </View>
      </Modal>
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
    gap: spacing.lg,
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
  scrollContent: {
    paddingHorizontal: spacing.xl,
    paddingBottom: spacing.xxxl,
  },
  emptyMsg: {
    ...typography.caption,
    paddingVertical: spacing.xxl,
  },
  ctaButton: {
    marginTop: spacing.xl,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(27, 35, 51, 0.45)',
    justifyContent: 'flex-end',
  },
  modalCard: {
    backgroundColor: colors.white,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: spacing.xxl,
    maxHeight: '88%',
  },
  modalTitle: {
    marginTop: 4,
    marginBottom: spacing.md,
  },
  modalScroll: {
    marginBottom: spacing.lg,
  },
  errorBox: {
    backgroundColor: colors.errorBg,
    borderWidth: 1,
    borderColor: colors.error,
    borderRadius: radii.sm,
    padding: spacing.md,
    marginBottom: spacing.md,
  },
  errorText: {
    ...typography.caption,
    color: colors.error,
  },
  chipSection: {
    marginBottom: spacing.lg,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
  modalActions: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  halfBtn: {
    flex: 1,
  },
});
