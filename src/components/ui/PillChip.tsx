import React from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import { colors, radii, touchTarget } from '@/theme/tokens';
import { fontFamilies } from '@/theme/typography';

interface PillChipProps {
  label: string;
  selected?: boolean;
  onPress: () => void;
}

export function PillChip({ label, selected = false, onPress }: PillChipProps) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      style={[styles.chip, selected ? styles.chipSelected : styles.chipDefault]}
    >
      <Text
        style={[styles.label, selected ? styles.labelSelected : styles.labelDefault]}
        maxFontSizeMultiplier={1.3}
      >
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chip: {
    minHeight: touchTarget.minHeight - 4,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: radii.pill,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipDefault: {
    backgroundColor: colors.white,
    borderColor: colors.line,
  },
  chipSelected: {
    backgroundColor: colors.navy,
    borderColor: colors.navy,
  },
  label: {
    fontFamily: fontFamilies.medium,
    fontSize: 13,
  },
  labelDefault: {
    color: colors.ink,
  },
  labelSelected: {
    color: colors.white,
    fontFamily: fontFamilies.semiBold,
  },
});
