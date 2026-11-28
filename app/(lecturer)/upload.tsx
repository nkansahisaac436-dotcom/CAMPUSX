import React, { useCallback, useEffect, useState } from 'react';
import * as DocumentPicker from 'expo-document-picker';
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  StructureFormModal,
  StructureSavedResult,
} from '@/components/StructureFormModal';
import { Button } from '@/components/ui/Button';
import { ListRow } from '@/components/ui/ListRow';
import { PillChip } from '@/components/ui/PillChip';
import { ScreenState } from '@/components/ui/ScreenState';
import { SelectField } from '@/components/ui/SelectField';
import { TopPageHeader } from '@/components/ui/TopPageHeader';
import { UnderlinedInput } from '@/components/ui/UnderlinedInput';
import { useAuth } from '@/context/AuthContext';
import {
  fetchCourses,
  fetchDepartments,
  fetchFaculties,
  fetchProgrammes,
} from '@/services/repositoryService';
import {
  checkDuplicateMaterialRemote,
  uploadAndPublishMaterial,
} from '@/services/uploadService';
import { colors, radii, spacing } from '@/theme/tokens';
import { fontFamilies, typography } from '@/theme/typography';
import {
  AcademicLevel,
  Course,
  Department,
  Faculty,
  MaterialType,
  Programme,
  SemesterNumber,
} from '@/types/models';
import { formatFileSize } from '@/utils/format';
import { computeFileSha256 } from '@/utils/hash';

const LEVELS: AcademicLevel[] = [100, 200, 300, 400];
const SEMESTERS: SemesterNumber[] = [1, 2];

const ALLOWED_MIME_TYPES = [
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
];

type UploadCategory = 'notes' | 'outline' | 'assignment' | 'past_question';

const CATEGORIES: { key: UploadCategory; label: string }[] = [
  { key: 'notes', label: 'Lecture notes' },
  { key: 'outline', label: 'Outline' },
  { key: 'assignment', label: 'Assignment' },
  { key: 'past_question', label: 'Past question' },
];

const YEAR_CHOICES = [2026, 2025, 2024, 2023, 2022];

interface PickedFileState {
  uri: string;
  name: string;
  size: number;
  mimeType: string;
  hash: string;
}

export default function LecturerUploadScreen() {
  const { profile } = useAuth();
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [loading, setLoading] = useState(true);

  const [faculties, setFaculties] = useState<Faculty[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [programmes, setProgrammes] = useState<Programme[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [allCourses, setAllCourses] = useState<Course[]>([]);

  // Step 1
  const [facultyId, setFacultyId] = useState('');
  const [departmentId, setDepartmentId] = useState('');
  const [programmeId, setProgrammeId] = useState('');

  // Step 2
  const [level, setLevel] = useState<AcademicLevel>(100);
  const [semester, setSemester] = useState<SemesterNumber>(1);
  const [selectedCourseId, setSelectedCourseId] = useState('');

  // Step 3
  const [category, setCategory] = useState<UploadCategory>('notes');
  const [pqFormat, setPqFormat] = useState<'past_question' | 'marking_guide'>(
    'past_question'
  );
  const [pqYear, setPqYear] = useState<number>(2024);
  const [pqSemester, setPqSemester] = useState<SemesterNumber>(1);
  const [title, setTitle] = useState('');
  const [pickedFile, setPickedFile] = useState<PickedFileState | null>(null);
  const [checkingDup, setCheckingDup] = useState(false);
  const [dupStatus, setDupStatus] = useState<{
    checked: boolean;
    isDuplicate: boolean;
    message: string;
  }>({ checked: false, isDuplicate: false, message: '' });
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);

  // Lecturer structure add modal
  const [structureModalKind, setStructureModalKind] = useState<
    'programme' | 'course' | null
  >(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [facs, depts, progs, myCrs, everyCrs] = await Promise.all([
        fetchFaculties(),
        fetchDepartments(),
        fetchProgrammes(),
        fetchCourses({ lecturerUid: profile?.uid }),
        fetchCourses(),
      ]);
      setFaculties(facs);
      setDepartments(depts);
      setProgrammes(progs);
      setCourses(myCrs);
      setAllCourses(everyCrs);
    } finally {
      setLoading(false);
    }
  }, [profile?.uid]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const faculty = faculties.find((f) => f.id === facultyId);
  const department = departments.find((d) => d.id === departmentId);
  const programme = programmes.find((p) => p.id === programmeId);
  const selectedCourse = courses.find((c) => c.id === selectedCourseId);

  const deptOptions = departments.filter((d) => d.facultyId === facultyId);
  const progOptions = programmes.filter((p) => p.departmentId === departmentId);

  const assignedCoursesForStep2 = courses.filter(
    (c) =>
      c.programmeId === programmeId &&
      c.level === level &&
      c.semester === semester
  );

  const effectiveMaterialType: MaterialType =
    category === 'past_question' ? pqFormat : category;

  const runDuplicateCheck = useCallback(
    async (file: PickedFileState | null, matTitle: string, matType: MaterialType) => {
      if (!selectedCourseId || !file || !matTitle.trim()) {
        setDupStatus({ checked: false, isDuplicate: false, message: '' });
        return;
      }
      setCheckingDup(true);
      try {
        const res = await checkDuplicateMaterialRemote({
          courseId: selectedCourseId,
          fileHash: file.hash,
          title: matTitle.trim(),
          type: matType,
        });
        if (res.isDuplicate) {
          setDupStatus({
            checked: true,
            isDuplicate: true,
            message: res.reason ?? 'Duplicate material detected.',
          });
        } else {
          setDupStatus({
            checked: true,
            isDuplicate: false,
            message: 'No duplicate found. Ready to publish.',
          });
        }
      } catch (err) {
        setDupStatus({
          checked: false,
          isDuplicate: false,
          message:
            err instanceof Error ? err.message : 'Could not verify duplicates yet.',
        });
      } finally {
        setCheckingDup(false);
      }
    },
    [selectedCourseId]
  );

  useEffect(() => {
    if (step === 3 && pickedFile && title.trim()) {
      const timer = setTimeout(() => {
        runDuplicateCheck(pickedFile, title, effectiveMaterialType);
      }, 350);
      return () => clearTimeout(timer);
    }
    return undefined;
  }, [step, pickedFile, title, effectiveMaterialType, runDuplicateCheck]);

  const handlePickDocument = async () => {
    try {
      const res = await DocumentPicker.getDocumentAsync({
        type: ALLOWED_MIME_TYPES,
        copyToCacheDirectory: true,
      });
      if (res.canceled || !res.assets?.length) return;
      const asset = res.assets[0];
      const mimeType = asset.mimeType ?? 'application/pdf';
      if (!ALLOWED_MIME_TYPES.includes(mimeType)) {
        Alert.alert('Unsupported file', 'Choose a PDF, PPTX, or DOCX file.');
        return;
      }
      setCheckingDup(true);
      const hash = await computeFileSha256(asset.uri);
      const nextFile: PickedFileState = {
        uri: asset.uri,
        name: asset.name,
        size: asset.size ?? 0,
        mimeType,
        hash,
      };
      setPickedFile(nextFile);
      if (!title.trim()) {
        const baseName = asset.name.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' ');
        setTitle(baseName);
      }
    } catch (err) {
      setCheckingDup(false);
      Alert.alert(
        'File error',
        err instanceof Error ? err.message : 'Unable to read selected file.'
      );
    }
  };

  const handlePublish = async () => {
    if (!selectedCourseId || !pickedFile || !title.trim()) return;
    setUploading(true);
    setUploadProgress(0);
    try {
      await uploadAndPublishMaterial({
        courseId: selectedCourseId,
        type: effectiveMaterialType,
        title: title.trim(),
        fileUri: pickedFile.uri,
        fileName: pickedFile.name,
        mimeType: pickedFile.mimeType,
        fileSize: pickedFile.size,
        fileHash: pickedFile.hash,
        year: category === 'past_question' ? pqYear : undefined,
        semester: category === 'past_question' ? pqSemester : undefined,
        onProgress: setUploadProgress,
      });
      Alert.alert('Published', 'Material is now available to students.', [
        {
          text: 'Done',
          onPress: () => {
            setStep(1);
            setSelectedCourseId('');
            setTitle('');
            setPickedFile(null);
            setDupStatus({ checked: false, isDuplicate: false, message: '' });
          },
        },
      ]);
    } catch (err) {
      Alert.alert(
        'Publish blocked',
        err instanceof Error ? err.message : 'Could not publish material.'
      );
    } finally {
      setUploading(false);
    }
  };

  const handleStructureSaved = async (result: StructureSavedResult) => {
    await loadData();
    if (result.facultyId) setFacultyId(result.facultyId);
    if (result.departmentId) setDepartmentId(result.departmentId);
    if (result.programmeId) setProgrammeId(result.programmeId);
    if (result.kind === 'course') {
      if (result.level) setLevel(result.level);
      if (result.semester) setSemester(result.semester);
      setSelectedCourseId(result.id);
      setStep(2);
    }
  };

  const handleSelectExistingStructure = (
    kind: 'programme' | 'course',
    item: Programme | Course
  ) => {
    setFacultyId(item.facultyId);
    setDepartmentId(item.departmentId);
    if (kind === 'programme') {
      setProgrammeId(item.id);
    } else {
      const crs = item as Course;
      setProgrammeId(crs.programmeId);
      setLevel(crs.level);
      setSemester(crs.semester);
      if (crs.lecturerIds?.includes(profile?.uid ?? '')) {
        setSelectedCourseId(crs.id);
      }
      setStep(2);
    }
  };

  const openAddStructure = (kind: 'programme' | 'course') => {
    if (faculties.length === 0 || departments.length === 0) {
      Alert.alert(
        'Structure unavailable',
        'No faculties or departments yet. Please contact the Admin.'
      );
      return;
    }
    setStructureModalKind(kind);
  };

  if (loading) {
    return <ScreenState mode="loading" title="Loading your courses..." />;
  }

  const stepEyebrow = `STEP ${step} OF 3`;
  const stepTitle =
    step === 1
      ? 'Where does it belong?'
      : step === 2
        ? 'Level, semester, course'
        : 'Add the file';

  const noParentsAvailable = faculties.length === 0 || departments.length === 0;

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <TopPageHeader
        eyebrow={stepEyebrow}
        title={stepTitle}
        onBack={step > 1 ? () => setStep((s) => (s === 3 ? 2 : 1)) : undefined}
        backLabel="← Back"
      />

      <View style={styles.progressRow}>
        {[1, 2, 3].map((idx) => (
          <View
            key={idx}
            style={[
              styles.progressSegment,
              idx <= step ? styles.progressActive : styles.progressInactive,
            ]}
          />
        ))}
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        {step === 1 ? (
          noParentsAvailable ? (
            <View style={styles.noticeBox}>
              <Text style={styles.noticeText}>
                No faculties or departments yet. Please contact the Admin.
              </Text>
            </View>
          ) : (
            <>
              <SelectField
                label="Faculty"
                placeholder="Select faculty"
                options={faculties.map((f) => ({ value: f.id, label: f.name }))}
                value={facultyId}
                onChange={(id) => {
                  setFacultyId(id);
                  setDepartmentId('');
                  setProgrammeId('');
                  setSelectedCourseId('');
                }}
              />
              <SelectField
                label="Department"
                placeholder={
                  facultyId ? 'Select department' : 'Choose faculty first'
                }
                options={deptOptions.map((d) => ({ value: d.id, label: d.name }))}
                value={departmentId}
                onChange={(id) => {
                  setDepartmentId(id);
                  setProgrammeId('');
                  setSelectedCourseId('');
                }}
                disabled={!facultyId}
              />
              <SelectField
                label="Programme"
                placeholder={
                  departmentId ? 'Select programme' : 'Choose department first'
                }
                options={progOptions.map((p) => ({ value: p.id, label: p.name }))}
                value={programmeId}
                onChange={(id) => {
                  setProgrammeId(id);
                  setSelectedCourseId('');
                }}
                disabled={!departmentId}
              />

              <View style={styles.addPromptBox}>
                <Text style={typography.caption}>
                  Programme or course not listed? Add it
                </Text>
                <View style={styles.addLinkRow}>
                  <Button
                    title="Add programme"
                    onPress={() => openAddStructure('programme')}
                    variant="outline"
                    style={styles.smallBtn}
                  />
                  <Button
                    title="Add course"
                    onPress={() => openAddStructure('course')}
                    variant="outline"
                    style={styles.smallBtn}
                  />
                </View>
              </View>

              <Button
                title="Continue"
                onPress={() => setStep(2)}
                disabled={!facultyId || !departmentId || !programmeId}
                variant="navy"
                style={styles.continueBtn}
              />
            </>
          )
        ) : null}

        {step === 2 ? (
          <>
            <View style={styles.breadcrumbBox}>
              <Text style={styles.breadcrumbText}>
                {faculty?.name} &gt; {department?.name} &gt; {programme?.name}
              </Text>
            </View>

            <Text style={typography.eyebrow}>LEVEL</Text>
            <View style={styles.chipRow}>
              {LEVELS.map((lvl) => (
                <PillChip
                  key={lvl}
                  label={String(lvl)}
                  selected={level === lvl}
                  onPress={() => {
                    setLevel(lvl);
                    setSelectedCourseId('');
                  }}
                />
              ))}
            </View>

            <Text style={typography.eyebrow}>SEMESTER</Text>
            <View style={styles.chipRow}>
              {SEMESTERS.map((sem) => (
                <PillChip
                  key={sem}
                  label={`Semester ${sem}`}
                  selected={semester === sem}
                  onPress={() => {
                    setSemester(sem);
                    setSelectedCourseId('');
                  }}
                />
              ))}
            </View>

            <Text style={[typography.eyebrow, styles.coursesLabel]}>
              YOUR COURSES HERE
            </Text>
            {assignedCoursesForStep2.length === 0 ? (
              <Text style={styles.emptyCourses}>
                No assigned courses match this programme, level, and semester.
              </Text>
            ) : (
              assignedCoursesForStep2.map((course) => {
                const isSelected = course.id === selectedCourseId;
                return (
                  <ListRow
                    key={course.id}
                    title={`${course.code} · ${course.title}`}
                    onPress={() => setSelectedCourseId(course.id)}
                    actionLabel={isSelected ? 'Selected' : 'Select'}
                    actionSelected={isSelected}
                  />
                );
              })
            )}

            <View style={styles.addPromptBox}>
              <Text style={typography.caption}>
                Programme or course not listed? Add it
              </Text>
              <View style={styles.addLinkRow}>
                <Button
                  title="Add course"
                  onPress={() => openAddStructure('course')}
                  variant="outline"
                  style={styles.smallBtn}
                />
              </View>
            </View>

            <Button
              title="Continue"
              onPress={() => setStep(3)}
              disabled={!selectedCourseId}
              variant="navy"
              style={styles.continueBtn}
            />
          </>
        ) : null}

        {step === 3 ? (
          <>
            <View style={styles.breadcrumbBox}>
              <Text style={styles.breadcrumbText}>
                {programme?.name} &gt; Level {level} &gt; Semester {semester} &gt;{' '}
                <Text style={styles.breadcrumbBold}>{selectedCourse?.code}</Text>
              </Text>
            </View>

            <View style={styles.chipRow}>
              {CATEGORIES.map((cat) => (
                <PillChip
                  key={cat.key}
                  label={cat.label}
                  selected={category === cat.key}
                  onPress={() => setCategory(cat.key)}
                />
              ))}
            </View>

            {category === 'past_question' ? (
              <View style={styles.vaultOptions}>
                <Text style={typography.eyebrow}>FORMAT</Text>
                <View style={styles.chipRow}>
                  <PillChip
                    label="Exam paper"
                    selected={pqFormat === 'past_question'}
                    onPress={() => setPqFormat('past_question')}
                  />
                  <PillChip
                    label="Marking guide"
                    selected={pqFormat === 'marking_guide'}
                    onPress={() => setPqFormat('marking_guide')}
                  />
                </View>

                <Text style={typography.eyebrow}>YEAR</Text>
                <View style={styles.chipRow}>
                  {YEAR_CHOICES.map((y) => (
                    <PillChip
                      key={y}
                      label={String(y)}
                      selected={pqYear === y}
                      onPress={() => setPqYear(y)}
                    />
                  ))}
                </View>

                <Text style={typography.eyebrow}>EXAM SEMESTER</Text>
                <View style={styles.chipRow}>
                  {SEMESTERS.map((s) => (
                    <PillChip
                      key={s}
                      label={`Semester ${s}`}
                      selected={pqSemester === s}
                      onPress={() => setPqSemester(s)}
                    />
                  ))}
                </View>
              </View>
            ) : null}

            <UnderlinedInput
              label="Title"
              placeholder="Week 5 – Testing"
              value={title}
              onChangeText={setTitle}
            />

            <Pressable
              onPress={handlePickDocument}
              accessibilityRole="button"
              style={styles.fileDropBox}
            >
              {pickedFile ? (
                <Text style={styles.fileSelectedText}>
                  {pickedFile.name} · {formatFileSize(pickedFile.size)}
                </Text>
              ) : (
                <Text style={styles.filePlaceholder}>
                  Tap to choose PDF, PPTX or DOCX
                </Text>
              )}
            </Pressable>

            {checkingDup ? (
              <Text style={styles.statusMuted}>Checking for duplicates...</Text>
            ) : dupStatus.message ? (
              <Text
                style={
                  dupStatus.isDuplicate ? styles.statusError : styles.statusReady
                }
              >
                {dupStatus.message}
              </Text>
            ) : null}

            <Button
              title={
                uploading
                  ? `Publishing (${Math.round(uploadProgress * 100)}%)...`
                  : 'Publish to students'
              }
              onPress={handlePublish}
              disabled={
                !pickedFile ||
                !title.trim() ||
                checkingDup ||
                dupStatus.isDuplicate ||
                uploading
              }
              loading={uploading}
              variant="gold"
              style={styles.publishBtn}
            />
          </>
        ) : null}
      </ScrollView>

      {structureModalKind ? (
        <StructureFormModal
          visible
          kind={structureModalKind}
          userRole="lecturer"
          currentUid={profile?.uid ?? ''}
          faculties={faculties}
          departments={departments}
          programmes={programmes}
          courses={allCourses}
          initialFacultyId={facultyId}
          initialDepartmentId={departmentId}
          initialProgrammeId={programmeId}
          initialLevel={level}
          initialSemester={semester}
          onClose={() => setStructureModalKind(null)}
          onSaved={handleStructureSaved}
          onSelectExisting={handleSelectExistingStructure}
        />
      ) : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.white },
  progressRow: {
    flexDirection: 'row',
    paddingHorizontal: spacing.xl,
    gap: spacing.sm,
    marginBottom: spacing.lg,
  },
  progressSegment: {
    flex: 1,
    height: 4,
    borderRadius: radii.pill,
  },
  progressActive: {
    backgroundColor: colors.gold,
  },
  progressInactive: {
    backgroundColor: colors.line,
  },
  content: {
    paddingHorizontal: spacing.xl,
    paddingBottom: spacing.xxxl,
  },
  noticeBox: {
    backgroundColor: colors.surface,
    borderRadius: radii.card,
    borderWidth: 1,
    borderColor: colors.line,
    padding: spacing.lg,
  },
  noticeText: {
    ...typography.body,
    fontSize: 14,
  },
  addPromptBox: {
    backgroundColor: colors.surface,
    borderRadius: radii.card,
    padding: spacing.md,
    marginTop: spacing.sm,
  },
  addLinkRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
  smallBtn: {
    flex: 1,
    minHeight: 44,
  },
  breadcrumbBox: {
    backgroundColor: colors.surface,
    borderRadius: radii.sm,
    padding: spacing.md,
    marginBottom: spacing.xl,
  },
  breadcrumbText: {
    ...typography.caption,
    color: colors.muted,
  },
  breadcrumbBold: {
    fontFamily: fontFamilies.bold,
    color: colors.navy,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    marginTop: spacing.sm,
    marginBottom: spacing.lg,
  },
  coursesLabel: {
    marginTop: spacing.xs,
    marginBottom: spacing.xs,
  },
  emptyCourses: {
    ...typography.caption,
    paddingVertical: spacing.lg,
  },
  continueBtn: {
    marginTop: spacing.xl,
  },
  vaultOptions: {
    marginBottom: spacing.sm,
  },
  fileDropBox: {
    minHeight: 74,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: colors.line,
    borderRadius: radii.button,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.lg,
    marginBottom: spacing.md,
  },
  filePlaceholder: {
    ...typography.caption,
    color: colors.muted,
  },
  fileSelectedText: {
    fontFamily: fontFamilies.semiBold,
    fontSize: 14,
    color: colors.ink,
    textAlign: 'center',
  },
  statusMuted: {
    ...typography.small,
    color: colors.muted,
    marginBottom: spacing.lg,
  },
  statusReady: {
    ...typography.small,
    color: colors.success,
    marginBottom: spacing.lg,
  },
  statusError: {
    ...typography.small,
    color: colors.error,
    marginBottom: spacing.lg,
  },
  publishBtn: {
    marginTop: spacing.sm,
  },
});
