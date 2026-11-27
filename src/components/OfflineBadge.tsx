import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { OfflineDownloadState } from '@/services/offlineService';
import { colors, radii } from '@/theme/tokens';
import { fontFamilies } from '@/theme/typography';

interface OfflineBadgeProps {
  state: OfflineDownloadState;
  progress?: number;
}

export function OfflineBadge({ state, progress = 0 }: OfflineBadgeProps) {
  const label =
    state === 'downloading'
      ? `Downloading ${Math.round(progress * 100)}%`
      : state === 'saved'
        ? 'Saved offline'
        : state === 'update_available'
          ? 'Update available'
          : 'Not downloaded';

  return (
    <View
      style={[
        styles.badge,
        state === 'saved' && styles.savedBadge,
        state === 'update_available' && styles.updateBadge,
      ]}
    >
      <Text
        style={[
          styles.text,
          state === 'saved' && styles.savedText,
          state === 'update_available' && styles.updateText,
        ]}
      >
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    alignSelf: 'flex-start',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radii.pill,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  savedBadge: {
    backgroundColor: colors.successBg,
    borderColor: colors.success,
  },
  updateBadge: {
    backgroundColor: colors.surface,
    borderColor: colors.gold,
  },
  text: {
    fontFamily: fontFamilies.medium,
    fontSize: 11,
    color: colors.muted,
  },
  savedText: {
    color: colors.success,
  },
  updateText: {
    color: colors.navy,
  },
});
