import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, spacing, touchTarget } from '@/theme/tokens';
import { fontFamilies, typography } from '@/theme/typography';

interface TopPageHeaderProps {
  eyebrow: string;
  title: string;
  onBack?: () => void;
  backLabel?: string;
}

export function TopPageHeader({
  eyebrow,
  title,
  onBack,
  backLabel = '← Back',
}: TopPageHeaderProps) {
  return (
    <View style={styles.container}>
      <View style={styles.topRow}>
        {onBack ? (
          <Pressable
            onPress={onBack}
            accessibilityRole="button"
            style={styles.backBtn}
            hitSlop={8}
          >
            <Text style={styles.backText}>{backLabel}</Text>
          </Pressable>
        ) : (
          <View />
        )}
        <Text style={styles.puMark}>PU</Text>
      </View>
      <Text style={typography.eyebrow} numberOfLines={1}>
        {eyebrow}
      </Text>
      <Text style={[typography.h1, styles.title]} maxFontSizeMultiplier={1.3}>
        {title}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.sm,
    paddingBottom: spacing.md,
    backgroundColor: colors.white,
  },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    minHeight: touchTarget.minHeight - 12,
    marginBottom: spacing.xs,
  },
  backBtn: {
    minHeight: touchTarget.minHeight - 8,
    justifyContent: 'center',
    paddingRight: spacing.md,
  },
  backText: {
    fontFamily: fontFamilies.medium,
    fontSize: 14,
    color: colors.navy,
  },
  puMark: {
    fontFamily: fontFamilies.bold,
    fontSize: 13,
    color: colors.navy,
  },
  title: {
    marginTop: 4,
  },
});
