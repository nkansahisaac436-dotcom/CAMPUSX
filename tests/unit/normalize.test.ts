import {
  findCloseMatches,
  isValidEmail,
  normalizeCourseCode,
  normalizeEmail,
  normalizeIdentifier,
  normalizeStructureName,
} from '@/utils/normalize';

describe('normalization and close-match helpers', () => {
  test('normalizes student and staff identifiers', () => {
    expect(normalizeIdentifier(' puis/23210033 ')).toBe('PUIS/23210033');
    expect(normalizeIdentifier('pu stf 041')).toBe('PUSTF041');
  });

  test('normalizes course codes for duplicate detection', () => {
    expect(normalizeCourseCode('ITC 401')).toBe('ITC401');
    expect(normalizeCourseCode('I.T.C. 401')).toBe('ITC401');
    expect(normalizeCourseCode(' itc-401 ')).toBe('ITC401');
    expect(normalizeCourseCode('itc401')).toBe('ITC401');
  });

  test('normalizes programme and structure names (trim, lowercase, remove dots and extra spaces)', () => {
    expect(normalizeStructureName('  B.Sc.   Information   Technology ')).toBe(
      'bsc information technology'
    );
    expect(normalizeStructureName('BSc Information Technology')).toBe(
      'bsc information technology'
    );
  });

  test('finds close matches for programmes and courses', () => {
    const candidates = [
      {
        id: 'p1',
        label: 'BSc Information Technology',
        normalized: 'bsc information technology',
      },
      {
        id: 'p2',
        label: 'BSc Accounting',
        normalized: 'bsc accounting',
      },
    ];

    const matches = findCloseMatches('BSc Info Technology', candidates);
    expect(matches.map((m) => m.id)).toContain('p1');
    expect(matches.map((m) => m.id)).not.toContain('p2');
  });

  test('validates and normalizes emails', () => {
    expect(normalizeEmail(' Student@Pentecost.EDU.gh ')).toBe('student@pentecost.edu.gh');
    expect(isValidEmail('staff@pentecost.edu.gh')).toBe(true);
    expect(isValidEmail('PUIS/23210033')).toBe(false);
  });
});
