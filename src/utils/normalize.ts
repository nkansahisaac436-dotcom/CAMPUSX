/**
 * Normalization and validation helpers used across client, rules checks, and tests.
 */

export function normalizeIdentifier(value: string): string {
  return value.trim().toUpperCase().replace(/\s+/g, '');
}

export function normalizeEmail(value: string): string {
  return value.trim().toLowerCase();
}

export function normalizeCourseCode(code: string): string {
  return code.trim().toUpperCase().replace(/[\s-]+/g, '');
}

export function isValidEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}

export function formatRoleLabel(role: 'student' | 'lecturer' | 'admin'): string {
  return role;
}
