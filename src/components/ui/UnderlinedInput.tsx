import React, { useState } from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  TextInputProps,
  View,
} from 'react-native';
import { colors, spacing, touchTarget } from '@/theme/tokens';
import { fontFamilies, typography } from '@/theme/typography';

interface UnderlinedInputProps extends Omit<TextInputProps, 'style'> {
  label: string;
  error?: string;
  isPassword?: boolean;
}

export function UnderlinedInput({
  label,
  error,
  isPassword = false,
  secureTextEntry,
  ...rest
}: UnderlinedInputProps) {
  const [focused, setFocused] = useState(false);
  const [revealed, setRevealed] = useState(false);

  const shouldMask = isPassword ? !revealed : Boolean(secureTextEntry);

  return (
    <View style={styles.container}>
      <Text style={styles.label} maxFontSizeMultiplier={1.3}>
        {label}
      </Text>
      <View
        style={[
          styles.inputRow,
          focused && styles.inputRowFocused,
          Boolean(error) && styles.inputRowError,
        ]}
      >
        <TextInput
          {...rest}
          secureTextEntry={shouldMask}
          placeholderTextColor={colors.muted}
          onFocus={(e) => {
            setFocused(true);
            rest.onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            rest.onBlur?.(e);
          }}
          style={styles.input}
          maxFontSizeMultiplier={1.35}
        />
        {isPassword ? (
          <Pressable
            onPress={() => setRevealed((prev) => !prev)}
            accessibilityRole="button"
            accessibilityLabel={revealed ? 'Hide password' : 'Show password'}
            style={styles.toggleBtn}
            hitSlop={8}
          >
            <Text style={styles.toggleText}>{revealed ? 'Hide' : 'Show'}</Text>
          </Pressable>
        ) : null}
      </View>
      {error ? (
        <Text style={styles.errorText} maxFontSizeMultiplier={1.3}>
          {error}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginBottom: spacing.lg,
  },
  label: {
    ...typography.label,
    marginBottom: 4,
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: touchTarget.minHeight,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
  inputRowFocused: {
    borderBottomColor: colors.navy,
    borderBottomWidth: 1.5,
  },
  inputRowError: {
    borderBottomColor: colors.error,
  },
  input: {
    flex: 1,
    fontFamily: fontFamilies.regular,
    fontSize: 15,
    color: colors.ink,
    paddingVertical: 10,
    paddingHorizontal: 0,
  },
  toggleBtn: {
    minHeight: touchTarget.minHeight,
    justifyContent: 'center',
    paddingLeft: spacing.sm,
  },
  toggleText: {
    fontFamily: fontFamilies.medium,
    fontSize: 13,
    color: colors.navy,
  },
  errorText: {
    ...typography.small,
    color: colors.error,
    marginTop: 4,
  },
});
