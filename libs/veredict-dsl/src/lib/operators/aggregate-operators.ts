import type { OperatorDef } from '../ast';
import {
  asArray,
  asNumberArray,
  compareNumberToComparison,
} from './coerce';
import type { EvalContext } from './eval-context';
import { OperatorBase } from './operator-base';

function ensureAll(ctx: EvalContext, name: string): void {
  if (ctx.mode !== 'all') {
    throw new Error(`${name} is only valid for all`);
  }
}

export class SumOperator extends OperatorBase {
  readonly kind = 'sum';

  evaluate(input: unknown, def: OperatorDef, ctx: EvalContext): unknown {
    ensureAll(ctx, 'SUM');
    const sum = asNumberArray(input).reduce((a, b) => a + b, 0);
    if (def.compare) return compareNumberToComparison(sum, def.compare);
    return sum;
  }
}

export class AvgOperator extends OperatorBase {
  readonly kind = 'avg';

  evaluate(input: unknown, def: OperatorDef, ctx: EvalContext): unknown {
    ensureAll(ctx, 'AVG');
    const nums = asNumberArray(input);
    const avg = nums.length === 0 ? NaN : nums.reduce((a, b) => a + b, 0) / nums.length;
    if (def.compare) return compareNumberToComparison(avg, def.compare);
    return avg;
  }
}

export class CountOperator extends OperatorBase {
  readonly kind = 'count';

  evaluate(input: unknown, def: OperatorDef, ctx: EvalContext): unknown {
    ensureAll(ctx, 'COUNT');
    const arr = asArray(input);
    const n = arr.filter((v) => v !== null && v !== undefined).length;
    if (def.compare) return compareNumberToComparison(n, def.compare);
    return n;
  }
}

export class MinOperator extends OperatorBase {
  readonly kind = 'min';

  evaluate(input: unknown, def: OperatorDef, ctx: EvalContext): unknown {
    ensureAll(ctx, 'MIN');
    const nums = asNumberArray(input).filter((x) => !Number.isNaN(x));
    const m = nums.length === 0 ? NaN : Math.min(...nums);
    if (def.compare) return compareNumberToComparison(m, def.compare);
    return m;
  }
}

export class MaxOperator extends OperatorBase {
  readonly kind = 'max';

  evaluate(input: unknown, def: OperatorDef, ctx: EvalContext): unknown {
    ensureAll(ctx, 'MAX');
    const nums = asNumberArray(input).filter((x) => !Number.isNaN(x));
    const m = nums.length === 0 ? NaN : Math.max(...nums);
    if (def.compare) return compareNumberToComparison(m, def.compare);
    return m;
  }
}
