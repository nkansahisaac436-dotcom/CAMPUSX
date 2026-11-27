/**
 * CampusSphere Design Tokens
 * Strict visual system derived from the approved PU UI screens.
 * No extra decorative colours or gradients (only login header curve uses navy + gold).
 */
export const colors = {
  navy: '#14306B',
  gold: '#F5B800',
  white: '#FFFFFF',
  ink: '#1B2333',
  muted: '#7A8499',
  line: '#E3E7EF',
  surface: '#F6F7FB',
  disabledButton: '#A6B2C8',
  error: '#B42318',
  errorBg: '#FEF3F2',
  success: '#146C43',
  successBg: '#ECFDF3',
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
} as const;

export const radii = {
  sm: 8,
  button: 12,
  card: 14,
  logoCard: 18,
  pill: 999,
} as const;

export const touchTarget = {
  minHeight: 44,
} as const;
