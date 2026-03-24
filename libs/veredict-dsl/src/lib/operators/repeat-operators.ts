import type { OperatorDef } from '../ast';
import { compareWithDslValue } from '../eval/value-helpers';
import { asArray, compareScalarToComparison } from './coerce';
import type { EvalContext } from './eval-context';
import { OperatorBase } from './operator-base';

function deepEqual(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (a === null || b === null) return a === b;
  if (typeof a !== typeof b) return false;
  if (typeof a !== 'object') return false;
  return JSON.stringify(a) === JSON.stringify(b);
}

export class MaxRepeatOperator extends OperatorBase {
  readonly kind = 'maxRepeat';

  evaluate(input: unknown, def: OperatorDef, _ctx: EvalContext): unknown {
    const arr = asArray(input);
    if (arr.length === 0) {
      const ratio = 0;
      return def.compare ? compareScalarToComparison(ratio, def.compare) : ratio;
    }
    const counts = new Map<string, number>();
    for (const x of arr) {
      const k = JSON.stringify(x);
      counts.set(k, (counts.get(k) ?? 0) + 1);
    }
    const max = Math.max(...counts.values());
    const ratio = max / arr.length;
    if (def.compare) return compareScalarToComparison(ratio, def.compare);
    return ratio;
  }
}

export class FullRepeatOperator extends OperatorBase {
  readonly kind = 'fullRepeat';

  evaluate(input: unknown, def: OperatorDef, _ctx: EvalContext): unknown {
    const arr = asArray(input);
    if (arr.length === 0) return false;
    const first = arr[0];
    const allSame = arr.every((x) => deepEqual(x, first));
    if (!allSame) return false;
    if (!def.rhs || def.rhs.kind === 'any') return true;
    return compareWithDslValue(first, 'eq', def.rhs);
  }
}
