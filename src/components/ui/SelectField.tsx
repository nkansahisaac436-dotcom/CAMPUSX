import React, { useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { colors, spacing, touchTarget } from '@/theme/tokens';
import { fontFamilies, typography } from '@/theme/typography';
import { Button } from './Button';

export interface SelectOption {
  value: string;
  label: string;
  subtitle?: string;
}

interface SelectFieldProps {
  label: string;
  placeholder: string;
  options: SelectOption[];
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
}

export function SelectField({
  label,
  placeholder,
  options,
  value,
  onChange,
  disabled = false,
}: SelectFieldProps) {
  const [open, setOpen] = useState(false);
  const selected = options.find((o) => o.value === value);

  return (
    <View style={styles.wrapper}>
      <Text style={typography.label}>{label}</Text>
      <Pressable
        onPress={() => !disabled && setOpen(true)}
        disabled={disabled}
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${selected?.label ?? placeholder}`}
        style={[styles.fieldRow, disabled && styles.disabledRow]}
      >
        <Text
          style={[styles.valueText, !selected && styles.placeholderText]}
          numberOfLines={1}
        >
          {selected ? selected.label : placeholder}
        </Text>
        <Text style={styles.arrow}>▾</Text>
      </Pressable>

      <Modal
        visible={open}
        transparent
        animationType="slide"
        onRequestClose={() => setOpen(false)}
      >
        <View style={styles.backdrop}>
          <View style={styles.sheet}>
            <Text style={typography.eyebrow}>{label.toUpperCase()}</Text>
            <Text style={[typography.h2, styles.sheetTitle]}>Select {label}</Text>
            <ScrollView style={styles.list}>
              {options.length === 0 ? (
                <Text style={[typography.caption, styles.emptyText]}>
                  No options available yet.
                </Text>
              ) : (
                options.map((opt) => {
                  const active = opt.value === value;
                  return (
                    <Pressable
                      key={opt.value}
                      onPress={() => {
                        onChange(opt.value);
                        setOpen(false);
                      }}
                      style={styles.optionRow}
                    >
                      <View style={styles.optionMain}>
                        <Text
                          style={[
                            styles.optionLabel,
                            active && styles.optionLabelActive,
                          ]}
                        >
                          {opt.label}
                        </Text>
                        {opt.subtitle ? (
                          <Text style={typography.caption}>{opt.subtitle}</Text>
                        ) : null}
                      </View>
                      {active ? <Text style={styles.check}>✓</Text> : null}
                    </Pressable>
                  );
                })
              )}
            </ScrollView>
            <Button title="Cancel" onPress={() => setOpen(false)} variant="outline" />
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    marginBottom: spacing.lg,
  },
  fieldRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: touchTarget.minHeight,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
    paddingVertical: 10,
  },
  disabledRow: {
    opacity: 0.5,
  },
  valueText: {
    flex: 1,
    fontFamily: fontFamilies.medium,
    fontSize: 15,
    color: colors.ink,
    marginRight: spacing.sm,
  },
  placeholderText: {
    fontFamily: fontFamilies.regular,
    color: colors.muted,
  },
  arrow: {
    fontSize: 14,
    color: colors.gold,
  },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(27, 35, 51, 0.45)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: colors.white,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: spacing.xxl,
    maxHeight: '75%',
  },
  sheetTitle: {
    marginTop: 4,
    marginBottom: spacing.md,
  },
  list: {
    marginBottom: spacing.lg,
  },
  emptyText: {
    paddingVertical: spacing.lg,
  },
  optionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 50,
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
  optionMain: {
    flex: 1,
  },
  optionLabel: {
    fontFamily: fontFamilies.medium,
    fontSize: 15,
    color: colors.ink,
  },
  optionLabelActive: {
    fontFamily: fontFamilies.bold,
    color: colors.navy,
  },
  check: {
    fontFamily: fontFamilies.bold,
    fontSize: 16,
    color: colors.gold,
  },
});
