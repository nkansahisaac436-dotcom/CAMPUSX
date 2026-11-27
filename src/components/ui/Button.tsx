import React from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  ViewStyle,
} from 'react-native';
import { colors, radii, touchTarget } from '@/theme/tokens';
import { typography } from '@/theme/typography';

export type ButtonVariant = 'navy' | 'gold' | 'outline' | 'ghost';

interface ButtonProps {
  title: string;
  onPress: () => void;
  variant?: ButtonVariant;
  disabled?: boolean;
  loading?: boolean;
  style?: ViewStyle;
  accessibilityLabel?: string;
}

export function Button({
  title,
  onPress,
  variant = 'navy',
  disabled = false,
  loading = false,
  style,
  accessibilityLabel,
}: ButtonProps) {
  const isDisabled = disabled || loading;

  const containerStyle = [
    styles.base,
    variant === 'navy' && styles.navy,
    variant === 'gold' && styles.gold,
    variant === 'outline' && styles.outline,
    variant === 'ghost' && styles.ghost,
    isDisabled && (variant === 'outline' || variant === 'ghost' ? styles.disabledOutline : styles.disabledSolid),
    style,
  ];

  const textColor =
    variant === 'navy'
      ? colors.white
      : variant === 'gold'
        ? colors.ink
        : variant === 'outline'
          ? colors.navy
          : colors.navy;

  return (
    <Pressable
      onPress={onPress}
      disabled={isDisabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? title}
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      style={({ pressed }) => [
        ...containerStyle,
        pressed && !isDisabled && styles.pressed,
      ]}
    >
      {loading ? (
        <ActivityIndicator
          size="small"
          color={variant === 'navy' ? colors.white : colors.navy}
        />
      ) : (
        <Text
          style={[
            typography.button,
            { color: isDisabled && variant === 'outline' ? colors.muted : textColor },
          ]}
          maxFontSizeMultiplier={1.4}
        >
          {title}
        </Text>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: Math.max(touchTarget.minHeight, 48),
    borderRadius: radii.button,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 18,
    paddingVertical: 12,
  },
  navy: {
    backgroundColor: colors.navy,
  },
  gold: {
    backgroundColor: colors.gold,
  },
  outline: {
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.line,
  },
  ghost: {
    backgroundColor: 'transparent',
  },
  disabledSolid: {
    backgroundColor: colors.disabledButton,
  },
  disabledOutline: {
    opacity: 0.55,
  },
  pressed: {
    opacity: 0.88,
  },
});
