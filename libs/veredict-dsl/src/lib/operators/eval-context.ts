export type EvalMode = 'each' | 'all';

export interface EvalContext {
  readonly mode: EvalMode;
}
