import type { TransformDef } from '../ast';

export abstract class TransformBase {
  abstract readonly kind: string;
  abstract apply(value: unknown, params?: Readonly<Record<string, unknown>>): unknown;

  applyDef(value: unknown, def: TransformDef): unknown {
    return this.apply(value, def.params);
  }
}
