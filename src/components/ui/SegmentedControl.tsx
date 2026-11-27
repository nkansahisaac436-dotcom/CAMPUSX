import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, radii, touchTarget } from '@/theme/tokens';
import { fontFamilies } from '@/theme/typography';

export interface SegmentOption<T extends string> {
  value: T;
  label: string;
}

interface SegmentedControlProps<T extends string> {
  options: SegmentOption<T>[];
  value: T;
  onChange: (value: T) => void;
}

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
}: SegmentedControlProps<T>) {
  return (
    <View style={styles.track} accessibilityRole="tablist">
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <Pressable
            key={opt.value}
            onPress={() => onChange(opt.value)}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            style={[styles.pill, active && styles.pillActive]}
          >
            <Text
              style={[styles.label, active && styles.labelActive]}
              maxFontSizeMultiplier={1.3}
              numberOfLines={1}
            >
              {opt.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    flexDirection: 'row',
    backgroundColor: colors.surface,
    borderRadius: radii.pill,
    padding: 4,
  },
  pill: {
    flex: 1,
    minHeight: touchTarget.minHeight - 4,
    borderRadius: radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 10,
  },
  pillActive: {
    backgroundColor: colors.navy,
  },
  label: {
    fontFamily: fontFamilies.medium,
    fontSize: 13,
    color: colors.muted,
  },
  labelActive: {
    fontFamily: fontFamilies.semiBold,
    color: colors.white,
  },
});
