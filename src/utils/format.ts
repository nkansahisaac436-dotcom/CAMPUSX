import { MaterialType } from '@/types/models';

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  const mb = kb / 1024;
  return `${mb.toFixed(1)} MB`;
}

export function formatMaterialType(type: MaterialType): string {
  switch (type) {
    case 'notes':
      return 'Lecture notes';
    case 'outline':
      return 'Outline';
    case 'assignment':
      return 'Assignment';
    case 'past_question':
      return 'Past question';
    case 'marking_guide':
      return 'Marking guide';
    default:
      return type;
  }
}

export function sanitizeFileName(name: string): string {
  return name.replace(/[^a-zA-Z0-9._-]/g, '_');
}
