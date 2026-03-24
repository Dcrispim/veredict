import type { OperatorDef } from '../ast';
import type { EvalContext } from './eval-context';

export abstract class OperatorBase {
  abstract readonly kind: string;
  abstract evaluate(
    input: unknown,
    def: OperatorDef,
    ctx: EvalContext
  ): unknown;
}
