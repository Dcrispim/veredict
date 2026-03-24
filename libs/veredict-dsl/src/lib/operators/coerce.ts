import type { Comparison, DslValue } from '../ast';
import { compareNumbers, compareWithDslValue, isBlank } from '../eval/value-helpers';

export function coerceNumber(value: unknown): number {
  if (typeof value === 'number' && !Number.isNaN(value)) return value;
  if (typeof value === 'string') {
    const n = Number(value);
    if (!Number.isNaN(n)) return n;
  }
  return NaN;
}

export function dslValueToNumber(v: DslValue): number {
  if (v.kind === 'number') return v.value;
  if (v.kind === 'string') return Number(v.value);
  throw new Error(`Expected numeric DSL value, got ${v.kind}`);
}

export function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

export function asNumberArray(value: unknown): number[] {
  return asArray(value).map((x) => coerceNumber(x));
}

export function compareNumberToComparison(n: number, c: Comparison): boolean {
  const target = dslValueToNumber(c.value);
  return compareNumbers(n, c.op, target);
}

/** Compare numeric or string-like values after `compare` on a computed scalar. */
export function compareScalarToComparison(value: unknown, c: Comparison): boolean {
  if (c.value.kind === 'any') return true;
  if (c.value.kind === 'blank') {
    const blank = isBlank(value);
    return c.op === 'eq' ? blank : c.op === 'neq' ? !blank : false;
  }
  const left = coerceNumber(value);
  if (!Number.isNaN(left) && (c.value.kind === 'number' || c.value.kind === 'string')) {
    const right = dslValueToNumber(c.value);
    if (!Number.isNaN(right)) return compareNumbers(left, c.op, right);
  }
  return compareWithDslValue(value, c.op, c.value);
}

export { compareWithDslValue };
