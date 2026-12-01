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
import { AuthHeader } from '@/components/AuthHeader';
import { Button } from '@/components/ui/Button';
import { SegmentedControl, SegmentOption } from '@/components/ui/SegmentedControl';
import { UnderlinedInput } from '@/components/ui/UnderlinedInput';
import { loginWithRole } from '@/services/authService';
import { colors, radii, spacing } from '@/theme/tokens';
import { fontFamilies, typography } from '@/theme/typography';
import { UserRole } from '@/types/models';

const ROLE_OPTIONS: SegmentOption<UserRole>[] = [
  { value: 'student', label: 'Student' },
  { value: 'lecturer', label: 'Lecturer' },
  { value: 'admin', label: 'Admin' },
];

const ROLE_CONFIG: Record<
  UserRole,
  {
    title: string;
    subtitle: string;
    identifierLabel: string;
    identifierPlaceholder: string;
  }
> = {
  student: {
    title: 'Student sign in',
    subtitle: 'Sign in to CampusSphere',
    identifierLabel: 'Student ID or email',
    identifierPlaceholder: 'PUIS/23210033 or email',
  },
  lecturer: {
    title: 'Lecturer sign in',
    subtitle: 'Lecturer portal',
    identifierLabel: 'Staff ID or email',
    identifierPlaceholder: 'PU-STF-01 or email',
  },
  admin: {
    title: 'Admin sign in',
    subtitle: 'Administration',
    identifierLabel: 'Admin email',
    identifierPlaceholder: 'admin@pentecost.edu.gh',
  },
};

export default function LoginScreen() {
  const router = useRouter();
  const [role, setRole] = useState<UserRole>('student');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const cfg = ROLE_CONFIG[role];

  const handleRoleChange = (nextRole: UserRole) => {
    setRole(nextRole);
    setError('');
  };

  const handleLogin = async () => {
    setError('');
    setSubmitting(true);
    try {
      await loginWithRole({
        identifier,
        password,
        selectedRole: role,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in.');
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
          <AuthHeader title={cfg.title} subtitle={cfg.subtitle} />

          <View style={styles.formContainer}>
            <View style={styles.segmentWrap}>
              <SegmentedControl
                options={ROLE_OPTIONS}
                value={role}
                onChange={handleRoleChange}
              />
            </View>

            {error ? (
              <View style={styles.errorBanner} accessibilityLiveRegion="polite">
                <Text style={styles.errorBannerText}>{error}</Text>
              </View>
            ) : null}

            <UnderlinedInput
              label={cfg.identifierLabel}
              placeholder={cfg.identifierPlaceholder}
              value={identifier}
              onChangeText={(text) => {
                setIdentifier(text);
                if (error) setError('');
              }}
              autoCapitalize="none"
              autoCorrect={false}
              spellCheck={false}
              keyboardType={role === 'admin' ? 'email-address' : 'default'}
              returnKeyType="next"
            />

            <UnderlinedInput
              label="Password"
              placeholder="••••••••"
              value={password}
              onChangeText={(text) => {
                setPassword(text);
                if (error) setError('');
              }}
              isPassword
              autoCapitalize="none"
              returnKeyType="done"
              onSubmitEditing={handleLogin}
            />

            <View style={styles.forgotRow}>
              <Pressable
                onPress={() => router.push('/(auth)/forgot-password')}
                accessibilityRole="button"
                hitSlop={8}
              >
                <Text style={styles.forgotText}>Forgot password?</Text>
              </Pressable>
            </View>

            <Button
              title="Login"
              onPress={handleLogin}
              loading={submitting}
              variant="navy"
              style={styles.loginButton}
            />

            <View style={styles.footer}>
              {role === 'student' ? (
                <>
                  <Pressable
                    onPress={() => router.push('/(auth)/register-student')}
                    accessibilityRole="button"
                    style={styles.footerPressable}
                  >
                    <Text style={styles.footerPrimary}>
                      New student?{' '}
                      <Text style={styles.footerLink}>Create account</Text>
                    </Text>
                  </Pressable>
                  <Text style={styles.footerSecondary}>
                    Your account is verified by the university
                  </Text>
                </>
              ) : null}

              {role === 'lecturer' ? (
                <>
                  <Pressable
                    onPress={() => router.push('/(auth)/register-lecturer')}
                    accessibilityRole="button"
                    style={styles.footerPressable}
                  >
                    <Text style={styles.footerPrimary}>
                      Not registered?{' '}
                      <Text style={styles.footerLink}>Request lecturer account</Text>
                    </Text>
                  </Pressable>
                  <Text style={styles.footerSecondary}>
                    Approved by the Admin office
                  </Text>
                </>
              ) : null}

              {role === 'admin' ? (
                <>
                  <Text style={styles.footerPrimary}>
                    Admin accounts are issued by the university.
                  </Text>
                  <Text style={styles.footerSecondary}>No self-registration</Text>
                </>
              ) : null}
            </View>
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
    paddingTop: spacing.lg,
    paddingBottom: spacing.xxxl,
  },
  segmentWrap: {
    marginBottom: spacing.lg,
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
  forgotRow: {
    alignItems: 'flex-end',
    marginTop: -spacing.sm,
    marginBottom: spacing.xl,
  },
  forgotText: {
    fontFamily: fontFamilies.medium,
    fontSize: 13,
    color: colors.navy,
  },
  loginButton: {
    marginBottom: spacing.xl,
  },
  footer: {
    alignItems: 'center',
  },
  footerPressable: {
    minHeight: 36,
    justifyContent: 'center',
  },
  footerPrimary: {
    ...typography.caption,
    color: colors.muted,
    textAlign: 'center',
  },
  footerLink: {
    fontFamily: fontFamilies.bold,
    color: colors.navy,
  },
  footerSecondary: {
    ...typography.small,
    color: colors.muted,
    marginTop: 4,
    textAlign: 'center',
  },
});
