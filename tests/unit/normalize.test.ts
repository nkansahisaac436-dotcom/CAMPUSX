import {
  isValidEmail,
  normalizeCourseCode,
  normalizeEmail,
  normalizeIdentifier,
} from '@/utils/normalize';

describe('normalization helpers', () => {
  test('normalizes student and staff identifiers', () => {
    expect(normalizeIdentifier(' puis/23210033 ')).toBe('PUIS/23210033');
    expect(normalizeIdentifier('pu stf 041')).toBe('PUSTF041');
  });

  test('normalizes course codes for duplicate detection', () => {
    expect(normalizeCourseCode('ITC 401')).toBe('ITC401');
    expect(normalizeCourseCode(' itc-401 ')).toBe('ITC401');
    expect(normalizeCourseCode('itc401')).toBe('ITC401');
  });

  test('validates and normalizes emails', () => {
    expect(normalizeEmail(' Student@Pentecost.EDU.gh ')).toBe('student@pentecost.edu.gh');
    expect(isValidEmail('staff@pentecost.edu.gh')).toBe(true);
    expect(isValidEmail('PUIS/23210033')).toBe(false);
  });
});
