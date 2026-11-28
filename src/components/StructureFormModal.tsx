import React, { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Button } from '@/components/ui/Button';
import { PillChip } from '@/components/ui/PillChip';
import { SelectField } from '@/components/ui/SelectField';
import { UnderlinedInput } from '@/components/ui/UnderlinedInput';
import {
  ArchiveImpact,
  archiveStructureItemRemote,
  getStructureArchiveImpact,
  requestStructureRemovalRemote,
  restoreStructureItemRemote,
  StructureKind,
  upsertCourseRemote,
  upsertDepartmentRemote,
  upsertFacultyRemote,
  upsertProgrammeRemote,
} from '@/services/adminStructureService';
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
  UserRole,
} from '@/types/models';
import {
  findCloseMatches,
  normalizeCourseCode,
  normalizeStructureName,
} from '@/utils/normalize';

const LEVELS: AcademicLevel[] = [100, 200, 300, 400];
const SEMESTERS: SemesterNumber[] = [1, 2];

export interface StructureSavedResult {
  kind: StructureKind;
  id: string;
  facultyId?: string;
  departmentId?: string;
  programmeId?: string;
  level?: AcademicLevel;
  semester?: SemesterNumber;
}

interface StructureFormModalProps {
  visible: boolean;
  kind: StructureKind;
  userRole: UserRole;
  currentUid: string;
  faculties: Faculty[];
  departments: Department[];
  programmes: Programme[];
  courses: Course[];
  lecturers?: UserProfile[];
  editingItem?: Faculty | Department | Programme | Course | null;
  initialFacultyId?: string;
  initialDepartmentId?: string;
  initialProgrammeId?: string;
  initialLevel?: AcademicLevel;
  initialSemester?: SemesterNumber;
  onClose: () => void;
  onSaved: (result: StructureSavedResult) => void;
  onSelectExisting?: (kind: 'programme' | 'course', item: Programme | Course) => void;
}

export function StructureFormModal({
  visible,
  kind,
  userRole,
  currentUid,
  faculties,
  departments,
  programmes,
  courses,
  lecturers = [],
  editingItem = null,
  initialFacultyId = '',
  initialDepartmentId = '',
  initialProgrammeId = '',
  initialLevel = 100,
  initialSemester = 1,
  onClose,
  onSaved,
  onSelectExisting,
}: StructureFormModalProps) {
  const isAdmin = userRole === 'admin';
  const activeFaculties = useMemo(
    () => faculties.filter((f) => f.active !== false),
    [faculties]
  );
  const activeDepartments = useMemo(
    () => departments.filter((d) => d.active !== false),
    [departments]
  );
  const activeProgrammes = useMemo(
    () => programmes.filter((p) => p.active !== false),
    [programmes]
  );
  const activeCourses = useMemo(
    () => courses.filter((c) => c.active !== false),
    [courses]
  );

  const [facultyId, setFacultyId] = useState('');
  const [departmentId, setDepartmentId] = useState('');
  const [programmeId, setProgrammeId] = useState('');
  const [nameInput, setNameInput] = useState('');
  const [codeInput, setCodeInput] = useState('');
  const [durationLevels, setDurationLevels] = useState(4);
  const [level, setLevel] = useState<AcademicLevel>(100);
  const [semester, setSemester] = useState<SemesterNumber>(1);
  const [lecturerIds, setLecturerIds] = useState<string[]>([]);
  const [confirmNoMatch, setConfirmNoMatch] = useState(false);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [archiving, setArchiving] = useState(false);

  useEffect(() => {
    if (!visible) return;
    setError('');
    setConfirmNoMatch(false);

    if (editingItem) {
      if (kind === 'faculty') {
        const f = editingItem as Faculty;
        setNameInput(f.name);
      } else if (kind === 'department') {
        const d = editingItem as Department;
        setFacultyId(d.facultyId);
        setNameInput(d.name);
      } else if (kind === 'programme') {
        const p = editingItem as Programme;
        setFacultyId(p.facultyId);
        setDepartmentId(p.departmentId);
        setNameInput(p.name);
        setDurationLevels(p.durationLevels || 4);
      } else {
        const c = editingItem as Course;
        setFacultyId(c.facultyId);
        setDepartmentId(c.departmentId);
        setProgrammeId(c.programmeId);
        setCodeInput(c.code);
        setNameInput(c.title);
        setLevel(c.level);
        setSemester(c.semester);
        setLecturerIds(c.lecturerIds ?? []);
      }
      return;
    }

    setFacultyId(initialFacultyId);
    setDepartmentId(initialFacultyId ? initialDepartmentId : '');
    setProgrammeId(initialFacultyId && initialDepartmentId ? initialProgrammeId : '');
    setNameInput('');
    setCodeInput('');
    setDurationLevels(4);
    setLevel(initialLevel);
    setSemester(initialSemester);
    setLecturerIds(userRole === 'lecturer' ? [currentUid] : []);
  }, [
    visible,
    editingItem,
    kind,
    initialFacultyId,
    initialDepartmentId,
    initialProgrammeId,
    initialLevel,
    initialSemester,
    userRole,
    currentUid,
  ]);

  const deptOptions = useMemo(
    () => activeDepartments.filter((d) => d.facultyId === facultyId),
    [activeDepartments, facultyId]
  );
  const progOptions = useMemo(
    () => activeProgrammes.filter((p) => p.departmentId === departmentId),
    [activeProgrammes, departmentId]
  );

  const selectedFaculty = faculties.find((f) => f.id === facultyId);
  const selectedDept = departments.find((d) => d.id === departmentId);
  const selectedProg = programmes.find((p) => p.id === programmeId);

  const breadcrumbParts: string[] = [];
  if (kind !== 'faculty') {
    breadcrumbParts.push(selectedFaculty?.name ?? 'Select faculty');
  }
  if (kind === 'programme' || kind === 'course') {
    breadcrumbParts.push(selectedDept?.name ?? 'Select department');
  }
  if (kind === 'course') {
    breadcrumbParts.push(selectedProg?.name ?? 'Select programme');
  }

  // Exact duplicate detection
  const exactDuplicateMessage = useMemo(() => {
    if (kind === 'programme' && departmentId && nameInput.trim()) {
      const norm = normalizeStructureName(nameInput);
      const dup = activeProgrammes.find((p) => {
        const pNorm = p.normalizedName ?? normalizeStructureName(p.name);
        return p.id !== editingItem?.id && p.departmentId === departmentId && pNorm === norm;
      });
      if (dup) {
        return 'This programme already exists. Please select it from the list.';
      }
    }
    if (kind === 'course' && programmeId && codeInput.trim()) {
      const normCode = normalizeCourseCode(codeInput);
      const dup = activeCourses.find((c) => {
        const cNorm = c.normalizedCode ?? normalizeCourseCode(c.code);
        return c.id !== editingItem?.id && c.programmeId === programmeId && cNorm === normCode;
      });
      if (dup) {
        return 'This course already exists in this programme. Please select it from the list.';
      }
    }
    return '';
  }, [
    kind,
    departmentId,
    programmeId,
    nameInput,
    codeInput,
    activeProgrammes,
    activeCourses,
    editingItem?.id,
  ]);

  // Close matches ("Did you mean ...?")
  const closeMatches = useMemo(() => {
    if (exactDuplicateMessage) return [];
    if (kind === 'programme' && nameInput.trim().length >= 2) {
      const pool = (departmentId ? progOptions : activeProgrammes).map((p) => ({
        id: p.id,
        label: p.name,
        normalized: p.normalizedName ?? normalizeStructureName(p.name),
        raw: p,
      }));
      return findCloseMatches(nameInput, pool, editingItem?.id);
    }
    if (kind === 'course' && programmeId && (nameInput.trim().length >= 2 || codeInput.trim().length >= 2)) {
      const pool = activeCourses
        .filter((c) => c.programmeId === programmeId)
        .map((c) => ({
          id: c.id,
          label: `${c.code} · ${c.title}`,
          normalized: c.normalizedTitle ?? normalizeStructureName(c.title),
          secondaryNormalized: normalizeStructureName(c.code),
          raw: c,
        }));
      const queryStr = nameInput.trim().length >= 2 ? nameInput : codeInput;
      return findCloseMatches(queryStr, pool, editingItem?.id);
    }
    return [];
  }, [
    exactDuplicateMessage,
    kind,
    departmentId,
    programmeId,
    nameInput,
    codeInput,
    progOptions,
    activeProgrammes,
    activeCourses,
    editingItem?.id,
  ]);

  useEffect(() => {
    setConfirmNoMatch(false);
  }, [nameInput, codeInput, departmentId, programmeId]);

  const missingParentsForLecturer =
    !isAdmin && (activeFaculties.length === 0 || activeDepartments.length === 0);

  const canSubmit = useMemo(() => {
    if (missingParentsForLecturer || saving) return false;
    if (exactDuplicateMessage) return false;
    if (closeMatches.length > 0 && !confirmNoMatch) return false;

    if (kind === 'faculty') return Boolean(nameInput.trim());
    if (kind === 'department') return Boolean(facultyId && nameInput.trim());
    if (kind === 'programme') {
      return Boolean(facultyId && departmentId && nameInput.trim());
    }
    return Boolean(
      facultyId &&
        departmentId &&
        programmeId &&
        codeInput.trim() &&
        nameInput.trim()
    );
  }, [
    missingParentsForLecturer,
    saving,
    exactDuplicateMessage,
    closeMatches.length,
    confirmNoMatch,
    kind,
    facultyId,
    departmentId,
    programmeId,
    codeInput,
    nameInput,
  ]);

  const handleSave = async () => {
    setError('');
    setSaving(true);
    try {
      if (kind === 'faculty') {
        const id = await upsertFacultyRemote({
          id: editingItem?.id,
          name: nameInput,
          active: editingItem ? editingItem.active !== false : true,
        });
        onSaved({ kind, id });
      } else if (kind === 'department') {
        const id = await upsertDepartmentRemote({
          id: editingItem?.id,
          facultyId,
          name: nameInput,
          active: editingItem ? editingItem.active !== false : true,
        });
        onSaved({ kind, id, facultyId });
      } else if (kind === 'programme') {
        const id = await upsertProgrammeRemote({
          id: editingItem?.id,
          facultyId,
          departmentId,
          name: nameInput,
          durationLevels,
          active: editingItem ? editingItem.active !== false : true,
        });
        onSaved({ kind, id, facultyId, departmentId, programmeId: id });
      } else {
        const id = await upsertCourseRemote({
          id: editingItem?.id,
          facultyId,
          departmentId,
          programmeId,
          code: codeInput,
          title: nameInput,
          level,
          semester,
          lecturerIds,
          active: editingItem ? editingItem.active !== false : true,
        });
        onSaved({
          kind,
          id,
          facultyId,
          departmentId,
          programmeId,
          level,
          semester,
        });
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save item.');
    } finally {
      setSaving(false);
    }
  };

  const formatImpactMessage = (impact: ArchiveImpact): string => {
    if (kind === 'programme') {
      return `This programme has ${impact.coursesCount} ${impact.coursesCount === 1 ? 'course' : 'courses'} and ${impact.materialsCount} ${impact.materialsCount === 1 ? 'material' : 'materials'}. Archive it?`;
    }
    if (kind === 'faculty') {
      return `This faculty has ${impact.departmentsCount} departments, ${impact.programmesCount} programmes, ${impact.coursesCount} courses, and ${impact.materialsCount} materials. Archive it?`;
    }
    if (kind === 'department') {
      return `This department has ${impact.programmesCount} programmes, ${impact.coursesCount} courses, and ${impact.materialsCount} materials. Archive it?`;
    }
    return `This course has ${impact.materialsCount} ${impact.materialsCount === 1 ? 'material' : 'materials'}. Archive it?`;
  };

  const handleArchive = async () => {
    if (!editingItem || !isAdmin) return;
    setArchiving(true);
    try {
      const impact = await getStructureArchiveImpact(kind, editingItem.id);
      Alert.alert('Confirm archive', formatImpactMessage(impact), [
        { text: 'Cancel', style: 'cancel', onPress: () => setArchiving(false) },
        {
          text: 'Archive',
          style: 'destructive',
          onPress: async () => {
            try {
              await archiveStructureItemRemote(kind, editingItem.id);
              onSaved({ kind, id: editingItem.id });
              onClose();
            } catch (err) {
              setError(err instanceof Error ? err.message : 'Archive failed.');
            } finally {
              setArchiving(false);
            }
          },
        },
      ]);
    } catch (err) {
      setArchiving(false);
      setError(err instanceof Error ? err.message : 'Could not calculate impact.');
    }
  };

  const handleRestore = async () => {
    if (!editingItem || !isAdmin) return;
    setArchiving(true);
    try {
      await restoreStructureItemRemote(kind, editingItem.id);
      onSaved({ kind, id: editingItem.id });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Restore failed.');
    } finally {
      setArchiving(false);
    }
  };

  const handleRequestRemoval = () => {
    if (!editingItem || (kind !== 'programme' && kind !== 'course')) return;
    Alert.alert(
      'Request removal',
      'Lecturers cannot delete programmes or courses directly. Send a removal request to the Admin office?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Send request',
          onPress: async () => {
            try {
              await requestStructureRemovalRemote(kind, editingItem.id);
              Alert.alert('Request sent', 'An administrator will review your request.');
              onClose();
            } catch (err) {
              setError(
                err instanceof Error ? err.message : 'Could not send removal request.'
              );
            }
          },
        },
      ]
    );
  };

  const toggleLecturer = (uid: string) => {
    setLecturerIds((prev) =>
      prev.includes(uid) ? prev.filter((id) => id !== uid) : [...prev, uid]
    );
  };

  const titleLabel = editingItem
    ? `Edit ${kind}`
    : `Add ${kind}`;

  const isArchived = editingItem?.active === false;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <Text style={typography.eyebrow}>
            {isAdmin ? 'ADMIN STRUCTURE' : 'LECTURER STRUCTURE'}
          </Text>
          <Text style={[typography.h2, styles.title]}>{titleLabel}</Text>

          {breadcrumbParts.length > 0 ? (
            <View style={styles.breadcrumbBox}>
              <Text style={styles.breadcrumbText}>
                {breadcrumbParts.join('  >  ')}
              </Text>
            </View>
          ) : null}

          <ScrollView style={styles.scroll} keyboardShouldPersistTaps="handled">
            {missingParentsForLecturer ? (
              <View style={styles.warningBox}>
                <Text style={styles.warningText}>
                  No faculties or departments yet. Please contact the Admin.
                </Text>
              </View>
            ) : (
              <>
                {error ? (
                  <View style={styles.errorBox}>
                    <Text style={styles.errorText}>{error}</Text>
                  </View>
                ) : null}

                {kind !== 'faculty' ? (
                  <SelectField
                    label="Faculty"
                    placeholder="Select faculty"
                    options={activeFaculties.map((f) => ({
                      value: f.id,
                      label: f.name,
                    }))}
                    value={facultyId}
                    onChange={(fid) => {
                      setFacultyId(fid);
                      setDepartmentId('');
                      setProgrammeId('');
                    }}
                  />
                ) : null}

                {kind === 'programme' || kind === 'course' ? (
                  <SelectField
                    label="Department"
                    placeholder={
                      facultyId ? 'Select department' : 'Choose faculty first'
                    }
                    options={deptOptions.map((d) => ({
                      value: d.id,
                      label: d.name,
                    }))}
                    value={departmentId}
                    onChange={(did) => {
                      setDepartmentId(did);
                      setProgrammeId('');
                    }}
                    disabled={!facultyId}
                  />
                ) : null}

                {kind === 'course' ? (
                  <SelectField
                    label="Programme"
                    placeholder={
                      departmentId ? 'Select programme' : 'Choose department first'
                    }
                    options={progOptions.map((p) => ({
                      value: p.id,
                      label: p.name,
                    }))}
                    value={programmeId}
                    onChange={setProgrammeId}
                    disabled={!departmentId}
                  />
                ) : null}

                {kind === 'course' ? (
                  <>
                    <View style={styles.chipSection}>
                      <Text style={typography.label}>Level</Text>
                      <View style={styles.chipRow}>
                        {LEVELS.map((lvl) => (
                          <PillChip
                            key={lvl}
                            label={String(lvl)}
                            selected={level === lvl}
                            onPress={() => setLevel(lvl)}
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
                            selected={semester === sem}
                            onPress={() => setSemester(sem)}
                          />
                        ))}
                      </View>
                    </View>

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
                  label={
                    kind === 'course'
                      ? 'Course title'
                      : kind === 'programme'
                        ? 'Programme name'
                        : kind === 'department'
                          ? 'Department name'
                          : 'Faculty name'
                  }
                  placeholder={
                    kind === 'faculty'
                      ? 'e.g. Science & Technology'
                      : kind === 'department'
                        ? 'e.g. Information Technology'
                        : kind === 'programme'
                          ? 'e.g. BSc Information Technology'
                          : 'e.g. Software Engineering'
                  }
                  value={nameInput}
                  onChangeText={setNameInput}
                />

                {kind === 'programme' ? (
                  <View style={styles.chipSection}>
                    <Text style={typography.label}>Number of levels</Text>
                    <View style={styles.chipRow}>
                      {[1, 2, 3, 4].map((dur) => (
                        <PillChip
                          key={dur}
                          label={`${dur} ${dur === 1 ? 'level' : 'levels'}`}
                          selected={durationLevels === dur}
                          onPress={() => setDurationLevels(dur)}
                        />
                      ))}
                    </View>
                  </View>
                ) : null}

                {exactDuplicateMessage ? (
                  <View style={styles.errorBox}>
                    <Text style={styles.errorText}>{exactDuplicateMessage}</Text>
                  </View>
                ) : null}

                {closeMatches.length > 0 ? (
                  <View style={styles.matchBox}>
                    <Text style={styles.matchHeading}>
                      Did you mean {closeMatches[0].label}?
                    </Text>
                    {closeMatches.map((m) => (
                      <Pressable
                        key={m.id}
                        onPress={() => {
                          if (onSelectExisting && (kind === 'programme' || kind === 'course')) {
                            onSelectExisting(kind, m.raw);
                            onClose();
                          }
                        }}
                        style={styles.matchRow}
                      >
                        <Text style={styles.matchLabel}>{m.label}</Text>
                        {onSelectExisting ? (
                          <Text style={styles.matchAction}>Select</Text>
                        ) : null}
                      </Pressable>
                    ))}

                    <Pressable
                      onPress={() => setConfirmNoMatch((v) => !v)}
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked: confirmNoMatch }}
                      style={styles.confirmRow}
                    >
                      <View
                        style={[
                          styles.checkbox,
                          confirmNoMatch && styles.checkboxChecked,
                        ]}
                      >
                        {confirmNoMatch ? <Text style={styles.check}>✓</Text> : null}
                      </View>
                      <Text style={styles.confirmText}>
                        None of these match — create a new {kind}
                      </Text>
                    </Pressable>
                  </View>
                ) : null}

                {kind === 'course' && isAdmin ? (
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
                            selected={lecturerIds.includes(lec.uid)}
                            onPress={() => toggleLecturer(lec.uid)}
                          />
                        ))}
                      </View>
                    )}
                  </View>
                ) : null}

                {editingItem && isAdmin ? (
                  <View style={styles.adminDangerRow}>
                    {isArchived ? (
                      <Button
                        title={`Restore ${kind}`}
                        onPress={handleRestore}
                        loading={archiving}
                        variant="gold"
                      />
                    ) : (
                      <Button
                        title={`Archive ${kind}`}
                        onPress={handleArchive}
                        loading={archiving}
                        variant="outline"
                      />
                    )}
                  </View>
                ) : null}

                {editingItem && !isAdmin && (kind === 'programme' || kind === 'course') ? (
                  <View style={styles.adminDangerRow}>
                    <Button
                      title="Request removal"
                      onPress={handleRequestRemoval}
                      variant="outline"
                    />
                  </View>
                ) : null}
              </>
            )}
          </ScrollView>

          <View style={styles.actions}>
            <Button
              title="Cancel"
              onPress={onClose}
              variant="outline"
              style={styles.halfBtn}
            />
            {!missingParentsForLecturer ? (
              <Button
                title={editingItem ? 'Save changes' : `Create ${kind}`}
                onPress={handleSave}
                disabled={!canSubmit}
                loading={saving}
                variant="navy"
                style={styles.halfBtn}
              />
            ) : null}
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(27, 35, 51, 0.45)',
    justifyContent: 'flex-end',
  },
  card: {
    backgroundColor: colors.white,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: spacing.xxl,
    maxHeight: '90%',
  },
  title: {
    marginTop: 4,
    marginBottom: spacing.sm,
  },
  breadcrumbBox: {
    backgroundColor: colors.surface,
    borderRadius: radii.sm,
    padding: spacing.md,
    marginBottom: spacing.md,
  },
  breadcrumbText: {
    ...typography.small,
    color: colors.navy,
  },
  scroll: {
    marginBottom: spacing.lg,
  },
  warningBox: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radii.card,
    padding: spacing.lg,
  },
  warningText: {
    ...typography.body,
    fontSize: 14,
    color: colors.ink,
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
  matchBox: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.gold,
    borderRadius: radii.card,
    padding: spacing.md,
    marginBottom: spacing.lg,
  },
  matchHeading: {
    fontFamily: fontFamilies.semiBold,
    fontSize: 13,
    color: colors.navy,
    marginBottom: spacing.sm,
  },
  matchRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    minHeight: 40,
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
  matchLabel: {
    fontFamily: fontFamilies.medium,
    fontSize: 14,
    color: colors.ink,
    flex: 1,
    marginRight: spacing.sm,
  },
  matchAction: {
    fontFamily: fontFamilies.semiBold,
    fontSize: 13,
    color: colors.navy,
  },
  confirmRow: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: touchTarget.minHeight,
    paddingTop: spacing.sm,
  },
  checkbox: {
    width: 20,
    height: 20,
    borderRadius: 5,
    borderWidth: 1.5,
    borderColor: colors.navy,
    backgroundColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: spacing.sm,
  },
  checkboxChecked: {
    backgroundColor: colors.navy,
  },
  check: {
    color: colors.white,
    fontFamily: fontFamilies.bold,
    fontSize: 12,
  },
  confirmText: {
    ...typography.caption,
    color: colors.ink,
    flex: 1,
  },
  adminDangerRow: {
    marginTop: spacing.sm,
    marginBottom: spacing.md,
  },
  actions: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  halfBtn: {
    flex: 1,
  },
});
