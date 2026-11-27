import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, radii, spacing, touchTarget } from '@/theme/tokens';
import { fontFamilies, typography } from '@/theme/typography';

interface ListRowProps {
  title: string;
  subtitle?: string;
  onPress?: () => void;
  actionLabel?: string;
  actionSelected?: boolean;
  onActionPress?: () => void;
  showChevron?: boolean;
}

export function ListRow({
  title,
  subtitle,
  onPress,
  actionLabel,
  actionSelected = false,
  onActionPress,
  showChevron = false,
}: ListRowProps) {
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? 'button' : undefined}
      style={({ pressed }) => [styles.row, pressed && onPress && styles.pressed]}
    >
      <View style={styles.main}>
        <Text style={typography.title} maxFontSizeMultiplier={1.3}>
          {title}
        </Text>
        {subtitle ? (
          <Text style={[typography.caption, styles.subtitle]} maxFontSizeMultiplier={1.3}>
            {subtitle}
          </Text>
        ) : null}
      </View>

      {actionLabel ? (
        <Pressable
          onPress={onActionPress ?? onPress}
          accessibilityRole="button"
          style={[
            styles.pillBtn,
            actionSelected ? styles.pillBtnSelected : styles.pillBtnDefault,
          ]}
        >
          <Text
            style={[
              styles.pillLabel,
              actionSelected ? styles.pillLabelSelected : styles.pillLabelDefault,
            ]}
          >
            {actionLabel}
          </Text>
        </Pressable>
      ) : showChevron ? (
        <Text style={styles.chevron}>›</Text>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 62,
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
    gap: spacing.md,
  },
  pressed: {
    backgroundColor: colors.surface,
  },
  main: {
    flex: 1,
  },
  subtitle: {
    marginTop: 2,
  },
  chevron: {
    fontFamily: fontFamilies.bold,
    fontSize: 22,
    color: colors.gold,
    lineHeight: 24,
  },
  pillBtn: {
    minHeight: touchTarget.minHeight - 10,
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: radii.pill,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pillBtnDefault: {
    backgroundColor: colors.surface,
    borderColor: colors.line,
  },
  pillBtnSelected: {
    backgroundColor: colors.navy,
    borderColor: colors.navy,
  },
  pillLabel: {
    fontFamily: fontFamilies.semiBold,
    fontSize: 12,
  },
  pillLabelDefault: {
    color: colors.navy,
  },
  pillLabelSelected: {
    color: colors.white,
  },
});
