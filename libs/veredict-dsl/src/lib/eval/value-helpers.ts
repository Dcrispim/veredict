import type { Comparison, DslValue } from '../ast';

export function isBlank(value: unknown): boolean {
  if (value === null || value === undefined) return true;
  if (typeof value === 'string') return value.trim() === '';
  if (Array.isArray(value)) return value.length === 0;
  return false;
}

/** Resolve {@link DslValue} to a runtime value used in comparisons (not for $ANY/$BLANK semantics). */
export function resolveRhsValue(v: DslValue): string | number | RegExp | unknown[] | null {
  switch (v.kind) {
    case 'number':
      return v.value;
    case 'string':
      return v.value;
    case 'regex':
      return new RegExp(v.pattern, v.flags ?? '');
    case 'list':
      return v.values.map((x) => resolveRhsValue(x));
    case 'any':
    case 'blank':
      return null;
    default:
      return null;
  }
}

export function compareNumbers(
  left: number,
  op: Comparison['op'],
  right: number
): boolean {
  switch (op) {
    case 'gt':
      return left > right;
    case 'lt':
      return left < right;
    case 'lte':
      return left <= right;
    case 'gte':
      return left >= right;
    case 'eq':
      return left === right;
    case 'neq':
      return left !== right;
    default:
      return false;
  }
}

export function compareWithDslValue(
  left: unknown,
  op: Comparison['op'],
  right: DslValue
): boolean {
  if (right.kind === 'any') return true;
  if (right.kind === 'blank') {
    const blank = isBlank(left);
    return op === 'eq' ? blank : op === 'neq' ? !blank : false;
  }
  if (right.kind === 'regex' && typeof left === 'string') {
    const re = new RegExp(right.pattern, right.flags ?? '');
    const ok = re.test(left);
    return op === 'eq' ? ok : op === 'neq' ? !ok : false;
  }
  if (right.kind === 'list') return false;
  const rv = resolveRhsValue(right);
  if (typeof left === 'number' && typeof rv === 'number') {
    return compareNumbers(left, op, rv);
  }
  if (typeof left === 'string' && typeof rv === 'string') {
    if (op === 'eq') return left === rv;
    if (op === 'neq') return left !== rv;
    return false;
  }
  if (op === 'eq') return left === rv;
  if (op === 'neq') return left !== rv;
  return false;
}
