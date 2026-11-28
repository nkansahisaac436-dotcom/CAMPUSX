import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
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
  fetchActiveLecturers,
  StructureKind,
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
  Course,
  Department,
  Faculty,
  Programme,
  UserProfile,
} from '@/types/models';

type StructureTab = 'faculties' | 'departments' | 'programmes' | 'courses';

const TABS: { key: StructureTab; label: string; kind: StructureKind }[] = [
  { key: 'faculties', label: 'Faculties', kind: 'faculty' },
  { key: 'departments', label: 'Departments', kind: 'department' },
  { key: 'programmes', label: 'Programmes', kind: 'programme' },
  { key: 'courses', label: 'Courses', kind: 'course' },
];

export default function AdminStructureScreen() {
  const { profile } = useAuth();
  const [tab, setTab] = useState<StructureTab>('faculties');
  const [loading, setLoading] = useState(true);
  const [faculties, setFaculties] = useState<Faculty[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [programmes, setProgrammes] = useState<Programme[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [lecturers, setLecturers] = useState<UserProfile[]>([]);

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [facultyFilter, setFacultyFilter] = useState('');
  const [lecturerOnlyFilter, setLecturerOnlyFilter] = useState(false);
  const [showArchived, setShowArchived] = useState(false);

  // Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<
    Faculty | Department | Programme | Course | null
  >(null);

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

  const currentKind: StructureKind =
    TABS.find((t) => t.key === tab)?.kind ?? 'faculty';

  const openCreateModal = () => {
    setEditingItem(null);
    setModalOpen(true);
  };

  const openEditModal = (
    item: Faculty | Department | Programme | Course
  ) => {
    setEditingItem(item);
    setModalOpen(true);
  };

  const trimmedSearch = searchQuery.trim().toLowerCase();
  const activeFaculties = useMemo(
    () => faculties.filter((f) => f.active !== false),
    [faculties]
  );

  const visibleFaculties = useMemo(
    () => faculties.filter((f) => showArchived || f.active !== false),
    [faculties, showArchived]
  );

  // Grouped Departments by Faculty
  const groupedDepartments = useMemo(() => {
    const groups: Array<{ faculty: Faculty; items: Department[] }> = [];
    for (const fac of faculties) {
      if (!showArchived && fac.active === false) continue;
      const items = departments.filter(
        (d) => d.facultyId === fac.id && (showArchived || d.active !== false)
      );
      if (items.length > 0) {
        groups.push({ faculty: fac, items });
      }
    }
    return groups;
  }, [faculties, departments, showArchived]);

  // Grouped Programmes by Department (with search, faculty filter, lecturer filter)
  const groupedProgrammes = useMemo(() => {
    const filtered = programmes.filter((p) => {
      if (!showArchived && p.active === false) return false;
      if (facultyFilter && p.facultyId !== facultyFilter) return false;
      if (lecturerOnlyFilter && p.createdByRole !== 'lecturer') return false;
      if (trimmedSearch && !p.name.toLowerCase().includes(trimmedSearch)) {
        return false;
      }
      return true;
    });

    const groups: Array<{
      header: string;
      departmentId: string;
      items: Programme[];
    }> = [];

    for (const dept of departments) {
      const items = filtered.filter((p) => p.departmentId === dept.id);
      if (items.length > 0) {
        const fac = faculties.find((f) => f.id === dept.facultyId);
        groups.push({
          header: `${fac?.name ?? 'Faculty'} › ${dept.name}`,
          departmentId: dept.id,
          items,
        });
      }
    }
    return groups;
  }, [
    programmes,
    departments,
    faculties,
    showArchived,
    facultyFilter,
    lecturerOnlyFilter,
    trimmedSearch,
  ]);

  // Grouped Courses by Programme and Level (with search, faculty filter, lecturer filter)
  const groupedCourses = useMemo(() => {
    const filtered = courses.filter((c) => {
      if (!showArchived && c.active === false) return false;
      if (facultyFilter && c.facultyId !== facultyFilter) return false;
      if (lecturerOnlyFilter && c.createdByRole !== 'lecturer') return false;
      if (
        trimmedSearch &&
        !c.code.toLowerCase().includes(trimmedSearch) &&
        !c.title.toLowerCase().includes(trimmedSearch)
      ) {
        return false;
      }
      return true;
    });

    const groups: Array<{
      key: string;
      header: string;
      items: Course[];
    }> = [];

    for (const prog of programmes) {
      const progCourses = filtered.filter((c) => c.programmeId === prog.id);
      if (progCourses.length === 0) continue;
      for (const lvl of [100, 200, 300, 400]) {
        const lvlCourses = progCourses.filter((c) => c.level === lvl);
        if (lvlCourses.length > 0) {
          groups.push({
            key: `${prog.id}_${lvl}`,
            header: `${prog.name} · Level ${lvl}`,
            items: lvlCourses,
          });
        }
      }
    }
    return groups;
  }, [
    courses,
    programmes,
    showArchived,
    facultyFilter,
    lecturerOnlyFilter,
    trimmedSearch,
  ]);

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
              onPress={() => {
                setTab(item.key);
                setSearchQuery('');
              }}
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
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
        >
          {(tab === 'programmes' || tab === 'courses') ? (
            <View style={styles.filterSection}>
              <View style={styles.searchBox}>
                <TextInput
                  value={searchQuery}
                  onChangeText={setSearchQuery}
                  placeholder={
                    tab === 'programmes'
                      ? 'Search programmes'
                      : 'Search course code or title'
                  }
                  placeholderTextColor={colors.muted}
                  style={styles.searchInput}
                />
              </View>

              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.filterChipsRow}
              >
                <PillChip
                  label="All faculties"
                  selected={facultyFilter === ''}
                  onPress={() => setFacultyFilter('')}
                />
                {activeFaculties.map((f) => (
                  <PillChip
                    key={f.id}
                    label={f.name}
                    selected={facultyFilter === f.id}
                    onPress={() =>
                      setFacultyFilter(facultyFilter === f.id ? '' : f.id)
                    }
                  />
                ))}
              </ScrollView>

              <View style={styles.toggleChipsRow}>
                <PillChip
                  label="Added by lecturers"
                  selected={lecturerOnlyFilter}
                  onPress={() => setLecturerOnlyFilter((v) => !v)}
                />
                <PillChip
                  label="Show archived"
                  selected={showArchived}
                  onPress={() => setShowArchived((v) => !v)}
                />
              </View>
            </View>
          ) : (
            <View style={styles.archivedBar}>
              <PillChip
                label="Show archived"
                selected={showArchived}
                onPress={() => setShowArchived((v) => !v)}
              />
            </View>
          )}

          {tab === 'faculties' &&
            (visibleFaculties.length === 0 ? (
              <Text style={styles.emptyMsg}>
                No faculties created yet. Add your first faculty below.
              </Text>
            ) : (
              visibleFaculties.map((f) => {
                const deptCount = departments.filter(
                  (d) => d.facultyId === f.id && d.active !== false
                ).length;
                return (
                  <ListRow
                    key={f.id}
                    title={f.active === false ? `${f.name} (Archived)` : f.name}
                    subtitle={`${deptCount} ${deptCount === 1 ? 'department' : 'departments'}`}
                    onPress={() => openEditModal(f)}
                    showChevron
                  />
                );
              })
            ))}

          {tab === 'departments' &&
            (groupedDepartments.length === 0 ? (
              <Text style={styles.emptyMsg}>
                No departments yet. Create a faculty first, then add departments.
              </Text>
            ) : (
              groupedDepartments.map((group) => (
                <View key={group.faculty.id} style={styles.groupBlock}>
                  <Text style={styles.groupHeader}>
                    {group.faculty.name.toUpperCase()}
                  </Text>
                  {group.items.map((d) => {
                    const progCount = programmes.filter(
                      (p) => p.departmentId === d.id && p.active !== false
                    ).length;
                    return (
                      <ListRow
                        key={d.id}
                        title={d.active === false ? `${d.name} (Archived)` : d.name}
                        subtitle={`${progCount} ${progCount === 1 ? 'programme' : 'programmes'}`}
                        onPress={() => openEditModal(d)}
                        showChevron
                      />
                    );
                  })}
                </View>
              ))
            ))}

          {tab === 'programmes' &&
            (groupedProgrammes.length === 0 ? (
              <Text style={styles.emptyMsg}>No matching programmes found.</Text>
            ) : (
              groupedProgrammes.map((group) => (
                <View key={group.departmentId} style={styles.groupBlock}>
                  <Text style={styles.groupHeader}>{group.header.toUpperCase()}</Text>
                  {group.items.map((p) => {
                    const badges: string[] = [
                      `${p.durationLevels ?? 4} levels`,
                    ];
                    if (p.createdByRole === 'lecturer') badges.push('Added by Lecturer');
                    if (p.removalRequestedAt) badges.push('Removal requested');
                    if (p.active === false) badges.push('Archived');
                    return (
                      <ListRow
                        key={p.id}
                        title={p.name}
                        subtitle={badges.join(' · ')}
                        onPress={() => openEditModal(p)}
                        showChevron
                      />
                    );
                  })}
                </View>
              ))
            ))}

          {tab === 'courses' &&
            (groupedCourses.length === 0 ? (
              <Text style={styles.emptyMsg}>No matching courses found.</Text>
            ) : (
              groupedCourses.map((group) => (
                <View key={group.key} style={styles.groupBlock}>
                  <Text style={styles.groupHeader}>{group.header.toUpperCase()}</Text>
                  {group.items.map((c) => {
                    const lecCount = c.lecturerIds?.length ?? 0;
                    const badges: string[] = [
                      `Sem ${c.semester}`,
                      `${lecCount} ${lecCount === 1 ? 'lecturer' : 'lecturers'}`,
                    ];
                    if (c.createdByRole === 'lecturer') badges.push('Added by Lecturer');
                    if (c.removalRequestedAt) badges.push('Removal requested');
                    if (c.active === false) badges.push('Archived');
                    return (
                      <ListRow
                        key={c.id}
                        title={`${c.code} · ${c.title}`}
                        subtitle={badges.join(' · ')}
                        onPress={() => openEditModal(c)}
                        showChevron
                      />
                    );
                  })}
                </View>
              ))
            ))}

          <Button
            title={ctaLabel}
            onPress={openCreateModal}
            variant="gold"
            style={styles.ctaButton}
          />
        </ScrollView>
      )}

      <StructureFormModal
        visible={modalOpen}
        kind={currentKind}
        userRole="admin"
        currentUid={profile?.uid ?? ''}
        faculties={faculties}
        departments={departments}
        programmes={programmes}
        courses={courses}
        lecturers={lecturers}
        editingItem={editingItem}
        onClose={() => setModalOpen(false)}
        onSaved={() => {
          loadAll();
        }}
      />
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
  filterSection: {
    paddingTop: spacing.md,
    gap: spacing.sm,
  },
  archivedBar: {
    paddingTop: spacing.md,
    flexDirection: 'row',
  },
  searchBox: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radii.button,
    paddingHorizontal: spacing.md,
    minHeight: touchTarget.minHeight,
    justifyContent: 'center',
  },
  searchInput: {
    fontFamily: fontFamilies.regular,
    fontSize: 14,
    color: colors.ink,
    paddingVertical: 10,
  },
  filterChipsRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  toggleChipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  groupBlock: {
    marginTop: spacing.lg,
  },
  groupHeader: {
    ...typography.eyebrow,
    color: colors.navy,
    marginBottom: spacing.xs,
  },
  emptyMsg: {
    ...typography.caption,
    paddingVertical: spacing.xxl,
  },
  ctaButton: {
    marginTop: spacing.xl,
  },
});
