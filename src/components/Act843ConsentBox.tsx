import React, { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { colors, radii, spacing, touchTarget } from '@/theme/tokens';
import { fontFamilies, typography } from '@/theme/typography';
import { Button } from './ui/Button';

interface Act843ConsentBoxProps {
  accepted: boolean;
  onToggle: (next: boolean) => void;
  error?: string;
}

export const ACT_843_CONSENT_VERSION = '2026.1';

export const ACT_843_NOTICE_PARAGRAPHS = [
  'Under the Ghana Data Protection Act, 2012 (Act 843), Pentecost University (CampusSphere) collects only the minimum personal information required to verify your academic identity and grant role-based access to course materials.',
  'Data collected: Full name, Student ID or Staff ID, email address, programme and level (for students), consent timestamp, and material download records for course analytics.',
  'Purpose & Security: Your data is used strictly for academic repository access, account verification by university administrators, and lecturer material analytics. Personal data is never sent to Sphere AI.',
  'Your Rights: You may view this consent record at any time and request deletion of your account and personal data from your Profile screen.',
];

export function Act843ConsentBox({
  accepted,
  onToggle,
  error,
}: Act843ConsentBoxProps) {
  const [modalVisible, setModalVisible] = useState(false);

  return (
    <View style={styles.wrapper}>
      <Pressable
        onPress={() => onToggle(!accepted)}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: accepted }}
        style={styles.row}
      >
        <View style={[styles.checkbox, accepted && styles.checkboxChecked]}>
          {accepted ? <Text style={styles.checkmark}>✓</Text> : null}
        </View>
        <View style={styles.textCol}>
          <Text style={styles.consentText} maxFontSizeMultiplier={1.3}>
            I consent to the collection and processing of my academic profile data in
            accordance with the{' '}
            <Text style={styles.boldText}>Ghana Data Protection Act (Act 843)</Text>.
          </Text>
        </View>
      </Pressable>

      <Pressable
        onPress={() => setModalVisible(true)}
        accessibilityRole="button"
        style={styles.detailsLink}
      >
        <Text style={styles.detailsLinkText}>Read Act 843 privacy notice</Text>
      </Pressable>

      {error ? <Text style={styles.errorText}>{error}</Text> : null}

      <Modal
        visible={modalVisible}
        animationType="slide"
        transparent
        onRequestClose={() => setModalVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={typography.eyebrow}>GHANA ACT 843</Text>
            <Text style={[typography.h2, styles.modalTitle]}>
              Data Protection & Privacy Notice
            </Text>
            <ScrollView style={styles.modalBody}>
              {ACT_843_NOTICE_PARAGRAPHS.map((paragraph, index) => (
                <Text key={index} style={styles.paragraph}>
                  {paragraph}
                </Text>
              ))}
            </ScrollView>
            <Button
              title="Close"
              onPress={() => setModalVisible(false)}
              variant="navy"
            />
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    marginTop: spacing.xs,
    marginBottom: spacing.lg,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    minHeight: touchTarget.minHeight,
    paddingVertical: 4,
  },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: colors.navy,
    backgroundColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
    marginRight: spacing.md,
  },
  checkboxChecked: {
    backgroundColor: colors.navy,
  },
  checkmark: {
    color: colors.white,
    fontFamily: fontFamilies.bold,
    fontSize: 13,
    lineHeight: 16,
  },
  textCol: {
    flex: 1,
  },
  consentText: {
    ...typography.caption,
    color: colors.ink,
    lineHeight: 19,
  },
  boldText: {
    fontFamily: fontFamilies.semiBold,
    color: colors.navy,
  },
  detailsLink: {
    alignSelf: 'flex-start',
    paddingVertical: 6,
    paddingLeft: 34,
  },
  detailsLinkText: {
    fontFamily: fontFamilies.medium,
    fontSize: 13,
    color: colors.navy,
    textDecorationLine: 'underline',
  },
  errorText: {
    ...typography.small,
    color: colors.error,
    paddingLeft: 34,
    marginTop: 2,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(27, 35, 51, 0.45)',
    justifyContent: 'flex-end',
  },
  modalCard: {
    backgroundColor: colors.white,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: spacing.xxl,
    maxHeight: '80%',
  },
  modalTitle: {
    marginTop: 4,
    marginBottom: spacing.md,
  },
  modalBody: {
    marginBottom: spacing.lg,
  },
  paragraph: {
    ...typography.body,
    fontSize: 14,
    marginBottom: spacing.md,
    color: colors.ink,
  },
});
