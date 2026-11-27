import React from 'react';
import { Tabs } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, touchTarget } from '@/theme/tokens';
import { fontFamilies } from '@/theme/typography';

type RoleTabBarProps = Parameters<
  NonNullable<React.ComponentProps<typeof Tabs>['tabBar']>
>[0];

/**
 * Text-only bottom navigation bar with a top gold (#F5B800) indicator on the active tab,
 * matching the approved CampusSphere UI screens. Routes with tabBarItemStyle.display === 'none'
 * are hidden from the bar while remaining navigable inside the group.
 */
export function RoleTabBar({
  state,
  descriptors,
  emitter,
  navigateToTab,
}: RoleTabBarProps) {
  const safeInsets = useSafeAreaInsets();

  const visibleRoutes = state.routes.filter((route) => {
    const itemStyle = descriptors[route.key]?.options?.tabBarItemStyle as
      | { display?: string }
      | undefined;
    return itemStyle?.display !== 'none';
  });

  return (
    <View style={[styles.container, { paddingBottom: Math.max(safeInsets.bottom, 6) }]}>
      {visibleRoutes.map((route) => {
        const routeIndex = state.routes.findIndex((r) => r.key === route.key);
        const { options } = descriptors[route.key];
        const label =
          typeof options.tabBarLabel === 'string'
            ? options.tabBarLabel
            : options.title ?? route.name;

        const isFocused = state.index === routeIndex;

        const onPress = () => {
          const event = emitter.emit({
            type: 'tabPress',
            target: route.key,
            canPreventDefault: true,
          });
          if (!isFocused && !event.defaultPrevented) {
            navigateToTab(route.key);
          }
        };

        return (
          <Pressable
            key={route.key}
            accessibilityRole="tab"
            accessibilityState={{ selected: isFocused }}
            accessibilityLabel={options.tabBarAccessibilityLabel ?? label}
            onPress={onPress}
            style={styles.tab}
          >
            <View
              style={[
                styles.indicator,
                isFocused ? styles.indicatorActive : styles.indicatorInactive,
              ]}
            />
            <Text
              style={[styles.label, isFocused ? styles.labelActive : styles.labelInactive]}
              numberOfLines={1}
              maxFontSizeMultiplier={1.2}
            >
              {label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    backgroundColor: colors.white,
    borderTopWidth: 1,
    borderTopColor: colors.line,
    paddingTop: 0,
  },
  tab: {
    flex: 1,
    minHeight: touchTarget.minHeight + 4,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  indicator: {
    position: 'absolute',
    top: 0,
    width: 34,
    height: 3,
    borderBottomLeftRadius: 2,
    borderBottomRightRadius: 2,
  },
  indicatorActive: {
    backgroundColor: colors.gold,
  },
  indicatorInactive: {
    backgroundColor: 'transparent',
  },
  label: {
    fontSize: 12,
    marginTop: 4,
  },
  labelActive: {
    fontFamily: fontFamilies.bold,
    color: colors.navy,
  },
  labelInactive: {
    fontFamily: fontFamilies.regular,
    color: colors.muted,
  },
});
