import { formatFileSize, formatMaterialType } from '@/utils/format';

describe('format helpers', () => {
  test('formats byte sizes cleanly', () => {
    expect(formatFileSize(0)).toBe('0 B');
    expect(formatFileSize(512)).toBe('512 B');
    expect(formatFileSize(2048)).toBe('2.0 KB');
    expect(formatFileSize(2 * 1024 * 1024)).toBe('2.0 MB');
  });

  test('formats material types to user-facing labels', () => {
    expect(formatMaterialType('notes')).toBe('Lecture notes');
    expect(formatMaterialType('past_question')).toBe('Past question');
    expect(formatMaterialType('marking_guide')).toBe('Marking guide');
  });
});
