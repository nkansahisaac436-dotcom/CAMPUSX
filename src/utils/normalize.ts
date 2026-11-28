/**
 * Normalization, validation, and close-match helpers used across client, rules, and tests.
 */

export function normalizeIdentifier(value: string): string {
  return value.trim().toUpperCase().replace(/\s+/g, '');
}

export function normalizeEmail(value: string): string {
  return value.trim().toLowerCase();
}

/**
 * Normalizes course codes: trims, uppercases, removes spaces, dots, and hyphens.
 * e.g. "I.T.C. 401" / "itc-401" -> "ITC401"
 */
export function normalizeCourseCode(code: string): string {
  return code.trim().toUpperCase().replace(/[\s.-]+/g, '');
}

/**
 * Normalizes programme/faculty/department/course names:
 * trims, lowercases, removes dots, and collapses extra whitespace.
 * e.g. "B.Sc.  Information   Technology" -> "bsc information technology"
 */
export function normalizeStructureName(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/\./g, '')
    .replace(/\s+/g, ' ');
}

export function isValidEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}

export function formatRoleLabel(role: 'student' | 'lecturer' | 'admin'): string {
  return role;
}

function levenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  const dp: number[] = Array.from({ length: n + 1 }, (_, i) => i);
  for (let i = 1; i <= m; i += 1) {
    let prev = i - 1;
    dp[0] = i;
    for (let j = 1; j <= n; j += 1) {
      const temp = dp[j];
      if (a[i - 1] === b[j - 1]) {
        dp[j] = prev;
      } else {
        dp[j] = 1 + Math.min(prev, dp[j], dp[j - 1]);
      }
      prev = temp;
    }
  }
  return dp[n];
}

export interface NamedCandidate {
  id: string;
  label: string;
  normalized: string;
  secondaryNormalized?: string;
}

/**
 * Finds close-matching existing programmes or courses for "Did you mean ...?" prompts.
 */
export function findCloseMatches<T extends NamedCandidate>(
  queryInput: string,
  candidates: T[],
  excludeId?: string
): T[] {
  const normQuery = normalizeStructureName(queryInput);
  if (normQuery.length < 2) return [];

  const queryTokens = normQuery.split(' ').filter((t) => t.length >= 2);

  return candidates
    .filter((c) => c.id !== excludeId)
    .filter((c) => {
      const target = c.normalized;
      const secondary = c.secondaryNormalized ?? '';
      if (!target && !secondary) return false;

      if (target === normQuery || secondary === normQuery) return true;
      if (target.includes(normQuery) || normQuery.includes(target)) return true;
      if (
        secondary &&
        (secondary.includes(normQuery) || normQuery.includes(secondary))
      ) {
        return true;
      }

      if (queryTokens.length > 0) {
        const targetTokens = target.split(' ');
        const overlap = queryTokens.filter((qt) =>
          targetTokens.some((tt) => tt.startsWith(qt) || qt.startsWith(tt))
        );
        if (overlap.length >= Math.min(2, queryTokens.length) && overlap.length >= 1) {
          // Avoid single short common word like "bsc" matching everything unless whole query is short
          const meaningful = overlap.filter((t) => t.length >= 4);
          if (meaningful.length > 0) return true;
        }
      }

      const dist = levenshtein(normQuery, target);
      return dist <= Math.max(2, Math.floor(target.length * 0.25));
    })
    .slice(0, 5);
}
