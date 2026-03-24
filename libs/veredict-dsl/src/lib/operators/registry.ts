import type { TransformDef } from '../ast';
import {
  AvgOperator,
  CountOperator,
  MaxOperator,
  MinOperator,
  SumOperator,
} from './aggregate-operators';
import {
  EqOperator,
  GteOperator,
  GtOperator,
  InOperator,
  LteOperator,
  LtOperator,
  MatchOperator,
  NeqOperator,
} from './comparison-operators';
import type { EvalContext } from './eval-context';
import { OperatorBase } from './operator-base';
import { FullRepeatOperator, MaxRepeatOperator } from './repeat-operators';
import { TransformBase } from './transform-base';
import { SplitTransform } from './transforms/split.transform';

const operators = new Map<string, OperatorBase>();
const transforms = new Map<string, TransformBase>();

let defaultsRegistered = false;

function registerOperator(op: OperatorBase): void {
  operators.set(op.kind, op);
}

function registerTransform(t: TransformBase): void {
  transforms.set(t.kind, t);
}

export function ensureDefaultOperatorsRegistered(): void {
  if (defaultsRegistered) return;
  defaultsRegistered = true;
  [
    new GtOperator(),
    new LtOperator(),
    new LteOperator(),
    new GteOperator(),
    new EqOperator(),
    new NeqOperator(),
    new InOperator(),
    new MatchOperator(),
    new SumOperator(),
    new AvgOperator(),
    new CountOperator(),
    new MinOperator(),
    new MaxOperator(),
    new MaxRepeatOperator(),
    new FullRepeatOperator(),
  ].forEach(registerOperator);
  [new SplitTransform()].forEach(registerTransform);
}

export function getOperator(kind: string): OperatorBase {
  ensureDefaultOperatorsRegistered();
  const op = operators.get(kind);
  if (!op) throw new Error(`Operator "${kind}" is not registered`);
  return op;
}

export function getTransform(kind: string): TransformBase {
  ensureDefaultOperatorsRegistered();
  const t = transforms.get(kind);
  if (!t) throw new Error(`Transform "${kind}" is not registered`);
  return t;
}

export function evaluateWithOperator(
  kind: string,
  input: unknown,
  def: import('../ast').OperatorDef,
  ctx: EvalContext
): unknown {
  return getOperator(kind).evaluate(input, def, ctx);
}

export function applyTransform(
  def: TransformDef,
  value: unknown
): unknown {
  return getTransform(def.kind).applyDef(value, def);
}
