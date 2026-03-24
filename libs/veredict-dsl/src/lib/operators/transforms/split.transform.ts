import { TransformBase } from '../transform-base';

export class SplitTransform extends TransformBase {
  readonly kind = 'split';

  apply(
    value: unknown,
    params?: Readonly<Record<string, unknown>>
  ): unknown {
    if (typeof value !== 'string') return [];
    const sep = (params?.['separator'] as string | undefined) ?? ',';
    return value.split(sep).map((s) => s.trim());
  }
}
