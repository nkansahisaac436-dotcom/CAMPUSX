import React from 'react';
import { Image, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { colors, radii, spacing } from '@/theme/tokens';
import { fontFamilies } from '@/theme/typography';

const PU_LOGO = require('../../assets/images/pu-logo.png');

interface AuthHeaderProps {
  title: string;
  subtitle: string;
  compact?: boolean;
}

/**
 * Curved Navy (#14306B) + Gold (#F5B800) header matching the approved login screens.
 * Respects top safe-area inset so the PU logo clears iOS Dynamic Island / notches.
 */
export function AuthHeader({ title, subtitle, compact = false }: AuthHeaderProps) {
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const safeTop = Math.max(insets.top, 28);
  const contentHeight = compact ? 176 : 212;
  const headerHeight = safeTop + contentHeight;
  const curveDrop = 32;

  const goldPath = `M0,0 L${width},0 L${width},${headerHeight - curveDrop} Q${width / 2},${headerHeight + 12} 0,${headerHeight - curveDrop} Z`;
  const navyPath = `M0,0 L${width},0 L${width},${headerHeight - curveDrop - 8} Q${width / 2},${headerHeight + 2} 0,${headerHeight - curveDrop - 8} Z`;

  return (
    <View style={[styles.wrapper, { height: headerHeight }]}>
      <Svg
        width={width}
        height={headerHeight}
        viewBox={`0 0 ${width} ${headerHeight}`}
        style={StyleSheet.absoluteFill}
      >
        <Path d={goldPath} fill={colors.gold} />
        <Path d={navyPath} fill={colors.navy} />
      </Svg>

      <View
        style={[
          styles.content,
          { paddingTop: safeTop + (compact ? 18 : 24) },
          compact && styles.contentCompact,
        ]}
      >
        <View style={[styles.logoBox, compact && styles.logoBoxCompact]}>
          <Image
            source={PU_LOGO}
            style={[styles.logo, compact && styles.logoCompact]}
            resizeMode="contain"
            accessibilityLabel="Pentecost University logo"
          />
        </View>
        <Text style={styles.title} maxFontSizeMultiplier={1.3}>
          {title}
        </Text>
        <Text style={styles.subtitle} maxFontSizeMultiplier={1.3}>
          {subtitle}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    width: '100%',
    backgroundColor: colors.white,
    justifyContent: 'flex-start',
    alignItems: 'center',
  },
  content: {
    alignItems: 'center',
    paddingHorizontal: spacing.xl,
    paddingBottom: spacing.xxl,
  },
  contentCompact: {
    paddingBottom: spacing.xl,
  },
  logoBox: {
    width: 72,
    height: 72,
    borderRadius: radii.logoCard,
    backgroundColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 8,
    marginBottom: spacing.md,
  },
  logoBoxCompact: {
    width: 58,
    height: 58,
    marginBottom: spacing.sm,
  },
  logo: {
    width: 56,
    height: 56,
  },
  logoCompact: {
    width: 44,
    height: 44,
  },
  title: {
    fontFamily: fontFamilies.bold,
    fontSize: 22,
    lineHeight: 28,
    color: colors.white,
    textAlign: 'center',
  },
  subtitle: {
    fontFamily: fontFamilies.regular,
    fontSize: 13,
    lineHeight: 18,
    color: colors.surface,
    opacity: 0.9,
    marginTop: 4,
    textAlign: 'center',
  },
});
