import type { Comparison, DslValue } from '../ast';

export function parseDslValue(token: string): DslValue {
  const u = token.trim();
  if (u === '$ANY') return { kind: 'any' };
  if (u === '$BLANK') return { kind: 'blank' };
  if (u.startsWith('/') && u.length > 1) {
    const rest = u.slice(1);
    const lastSlash = rest.lastIndexOf('/');
    if (lastSlash >= 0) {
      const pattern = rest.slice(0, lastSlash);
      const flags = rest.slice(lastSlash + 1);
      return { kind: 'regex', pattern, flags: flags || undefined };
    }
  }
  if (u !== '' && !Number.isNaN(Number(u)) && !/^0\d/.test(u)) {
    return { kind: 'number', value: Number(u) };
  }
  return { kind: 'string', value: u };
}

export function parseComparisonOp(
  word: string
): Comparison['op'] | undefined {
  const w = word.toLowerCase();
  const validOps = ['gt', 'lt', 'lte', 'gte', 'eq', 'neq'];
  const out = validOps.includes(w) ? w : undefined;
  return out as Comparison['op'] | undefined;
}
