import React, { useState } from 'react';
import { useRouter } from 'expo-router';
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
import { UnderlinedInput } from '@/components/ui/UnderlinedInput';
import { registerLecturerAccount } from '@/services/authService';
import { colors, radii, spacing } from '@/theme/tokens';
import { fontFamilies, typography } from '@/theme/typography';

export default function RegisterLecturerScreen() {
  const router = useRouter();
  const [fullName, setFullName] = useState('');
  const [staffId, setStaffId] = useState('');
  const [email, setEmail] = useState('');
  const [departmentNote, setDepartmentNote] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [consentAccepted, setConsentAccepted] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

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
      await registerLecturerAccount({
        fullName,
        staffId,
        email,
        departmentNote,
        password,
        consentAccepted,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit request.');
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
            title="Lecturer account"
            subtitle="Request verification from the Admin office"
            compact
          />

          <View style={styles.formContainer}>
            {error ? (
              <View style={styles.errorBanner} accessibilityLiveRegion="polite">
                <Text style={styles.errorBannerText}>{error}</Text>
              </View>
            ) : null}

            <UnderlinedInput
              label="Full name & title"
              placeholder="e.g. Dr. Kwame Mensah"
              value={fullName}
              onChangeText={setFullName}
              autoCapitalize="words"
            />

            <UnderlinedInput
              label="Staff ID"
              placeholder="e.g. PU-STF-041"
              value={staffId}
              onChangeText={setStaffId}
              autoCapitalize="characters"
              autoCorrect={false}
            />

            <UnderlinedInput
              label="University email"
              placeholder="staff@pentecost.edu.gh"
              value={email}
              onChangeText={setEmail}
              autoCapitalize="none"
              keyboardType="email-address"
            />

            <UnderlinedInput
              label="Faculty / Department"
              placeholder="e.g. Science & Technology · IT"
              value={departmentNote}
              onChangeText={setDepartmentNote}
              autoCapitalize="words"
            />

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
              title="Request lecturer account"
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
                Already approved? <Text style={styles.backBold}>Sign in</Text>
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
