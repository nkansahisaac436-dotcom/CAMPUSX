import React, { useEffect, useState } from 'react';
import { useRouter } from 'expo-router';
import { collection, getDocs, query, where } from 'firebase/firestore';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Act843ConsentBox } from '@/components/Act843ConsentBox';
import { AuthHeader } from '@/components/AuthHeader';
import { Button } from '@/components/ui/Button';
import { PillChip } from '@/components/ui/PillChip';
import { UnderlinedInput } from '@/components/ui/UnderlinedInput';
import { db } from '@/config/firebase';
import { registerStudentAccount } from '@/services/authService';
import { colors, radii, spacing } from '@/theme/tokens';
import { fontFamilies, typography } from '@/theme/typography';
import { AcademicLevel, Programme } from '@/types/models';

const LEVELS: AcademicLevel[] = [100, 200, 300, 400];

export default function RegisterStudentScreen() {
  const router = useRouter();
  const [fullName, setFullName] = useState('');
  const [studentId, setStudentId] = useState('');
  const [email, setEmail] = useState('');
  const [programmes, setProgrammes] = useState<Programme[]>([]);
  const [selectedProgrammeId, setSelectedProgrammeId] = useState('');
  const [customProgrammeName, setCustomProgrammeName] = useState('');
  const [level, setLevel] = useState<AcademicLevel>(100);
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [consentAccepted, setConsentAccepted] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const snap = await getDocs(
          query(collection(db, 'programmes'), where('active', '==', true))
        );
        if (!active) return;
        const rows = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<Programme, 'id'>),
        }));
        setProgrammes(rows);
      } catch {
        // Structure may be empty or restricted prior to auth; fallback input stays available
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const selectedProgramme = programmes.find((p) => p.id === selectedProgrammeId);

  const handleSubmit = async () => {
    setError('');
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    if (!consentAccepted) {
      setError('Please tick the Ghana Data Protection Act (Act 843) consent checkbox.');
      return;
    }

    setSubmitting(true);
    try {
      await registerStudentAccount({
        fullName,
        studentId,
        email,
        programmeId: selectedProgramme?.id,
        programmeName: selectedProgramme?.name ?? customProgrammeName,
        level,
        password,
        consentAccepted,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create account.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['bottom']}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          bounces={false}
        >
          <AuthHeader
            title="Create account"
            subtitle="Student registration · Pentecost University"
            compact
          />

          <View style={styles.formContainer}>
            {error ? (
              <View style={styles.errorBanner} accessibilityLiveRegion="polite">
                <Text style={styles.errorBannerText}>{error}</Text>
              </View>
            ) : null}

            <UnderlinedInput
              label="Full name"
              placeholder="e.g. Nkansah Isaac"
              value={fullName}
              onChangeText={setFullName}
              autoCapitalize="words"
            />

            <UnderlinedInput
              label="Student ID"
              placeholder="PUIS/23210033"
              value={studentId}
              onChangeText={setStudentId}
              autoCapitalize="characters"
              autoCorrect={false}
            />

            <UnderlinedInput
              label="Email address"
              placeholder="student@pentecost.edu.gh"
              value={email}
              onChangeText={setEmail}
              autoCapitalize="none"
              keyboardType="email-address"
            />

            {programmes.length > 0 ? (
              <View style={styles.fieldGroup}>
                <Text style={styles.groupLabel}>Programme</Text>
                <View style={styles.chipRow}>
                  {programmes.map((prog) => (
                    <PillChip
                      key={prog.id}
                      label={prog.name}
                      selected={selectedProgrammeId === prog.id}
                      onPress={() => setSelectedProgrammeId(prog.id)}
                    />
                  ))}
                </View>
              </View>
            ) : (
              <UnderlinedInput
                label="Programme"
                placeholder="e.g. BSc Information Technology"
                value={customProgrammeName}
                onChangeText={setCustomProgrammeName}
                autoCapitalize="words"
              />
            )}

            <View style={styles.fieldGroup}>
              <Text style={styles.groupLabel}>Level</Text>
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

            <UnderlinedInput
              label="Password"
              placeholder="Minimum 8 characters"
              value={password}
              onChangeText={setPassword}
              isPassword
              autoCapitalize="none"
            />

            <UnderlinedInput
              label="Confirm password"
              placeholder="Re-enter password"
              value={confirmPassword}
              onChangeText={setConfirmPassword}
              isPassword
              autoCapitalize="none"
            />

            <Act843ConsentBox
              accepted={consentAccepted}
              onToggle={(next) => {
                setConsentAccepted(next);
                if (error) setError('');
              }}
            />

            <Button
              title="Create student account"
              onPress={handleSubmit}
              loading={submitting}
              variant="navy"
              style={styles.submitBtn}
            />

            <Pressable
              onPress={() => router.replace('/(auth)/login')}
              accessibilityRole="button"
              style={styles.backLink}
            >
              <Text style={styles.backLinkText}>
                Already registered? <Text style={styles.backBold}>Sign in</Text>
              </Text>
            </Pressable>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.white,
  },
  flex: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    backgroundColor: colors.white,
  },
  formContainer: {
    paddingHorizontal: spacing.xxl,
    paddingTop: spacing.xl,
    paddingBottom: spacing.xxxl,
  },
  errorBanner: {
    backgroundColor: colors.errorBg,
    borderWidth: 1,
    borderColor: colors.error,
    borderRadius: radii.sm,
    padding: spacing.md,
    marginBottom: spacing.lg,
  },
  errorBannerText: {
    ...typography.caption,
    color: colors.error,
  },
  fieldGroup: {
    marginBottom: spacing.lg,
  },
  groupLabel: {
    ...typography.label,
    marginBottom: spacing.sm,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  submitBtn: {
    marginBottom: spacing.lg,
  },
  backLink: {
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  backLinkText: {
    ...typography.caption,
    color: colors.muted,
  },
  backBold: {
    fontFamily: fontFamilies.bold,
    color: colors.navy,
  },
});
