import type { OperatorDef } from '../ast';
import { compareWithDslValue } from '../eval/value-helpers';
import { coerceNumber, dslValueToNumber } from './coerce';
import type { EvalContext } from './eval-context';
import { OperatorBase } from './operator-base';

function ensureRhs(def: OperatorDef): void {
  if (!def.rhs) throw new Error(`${def.kind} requires a right-hand value`);
}

export class GtOperator extends OperatorBase {
  readonly kind = 'gt';

  evaluate(input: unknown, def: OperatorDef, _ctx: EvalContext): unknown {
    ensureRhs(def);
    return coerceNumber(input) > dslValueToNumber(def.rhs!);
  }
}

export class LtOperator extends OperatorBase {
  readonly kind = 'lt';

  evaluate(input: unknown, def: OperatorDef, _ctx: EvalContext): unknown {
    ensureRhs(def);
    return coerceNumber(input) < dslValueToNumber(def.rhs!);
  }
}

export class LteOperator extends OperatorBase {
  readonly kind = 'lte';

  evaluate(input: unknown, def: OperatorDef, _ctx: EvalContext): unknown {
    ensureRhs(def);
    return coerceNumber(input) <= dslValueToNumber(def.rhs!);
  }
}

export class GteOperator extends OperatorBase {
  readonly kind = 'gte';

  evaluate(input: unknown, def: OperatorDef, _ctx: EvalContext): unknown {
    ensureRhs(def);
    return coerceNumber(input) >= dslValueToNumber(def.rhs!);
  }
}

export class EqOperator extends OperatorBase {
  readonly kind = 'eq';

  evaluate(input: unknown, def: OperatorDef, _ctx: EvalContext): unknown {
    ensureRhs(def);
    if (def.rhs!.kind === 'any') return true;
    return compareWithDslValue(input, 'eq', def.rhs!);
  }
}

export class NeqOperator extends OperatorBase {
  readonly kind = 'neq';

  evaluate(input: unknown, def: OperatorDef, _ctx: EvalContext): unknown {
    ensureRhs(def);
    if (def.rhs!.kind === 'any') return true;
    return compareWithDslValue(input, 'neq', def.rhs!);
  }
}

export class InOperator extends OperatorBase {
  readonly kind = 'in';

  evaluate(input: unknown, def: OperatorDef, _ctx: EvalContext): unknown {
    const list = def.rhsList;
    if (!list?.length) return false;
    return list.some((v) => compareWithDslValue(input, 'eq', v));
  }
}

export class MatchOperator extends OperatorBase {
  readonly kind = 'match';

  evaluate(input: unknown, def: OperatorDef, _ctx: EvalContext): unknown {
    ensureRhs(def);
    const rhs = def.rhs!;
    if (rhs.kind !== 'regex') {
      throw new Error('MATCH requires a regex value');
    }
    if (typeof input !== 'string') return false;
    const re = new RegExp(rhs.pattern, rhs.flags ?? '');
    return re.test(input);
  }
}
