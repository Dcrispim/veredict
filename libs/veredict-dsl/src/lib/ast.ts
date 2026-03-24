/** Root of a parsed DSL program (não confundir com o tipo de resultado de análise do domínio veredict). */
export type DslAnalysisType = 'each' | 'all' | 'eachOne';

/** 
@param type - Type of analysis (`each`, `all`, `eachOne`).
@param name - Name of the analysis.
@param filter - Optional pre-filter operations (same shape as main operations).
@param operations - Main operations to be executed.

Example:
```
each: PurchasePOC
    quantidade GT 10
    status EQ 1
```
```
all: SomaTotal
    quantidade SUM LT 10000
```
```
eachOne: PurchasePOC
    filter:
      status NEQ 9
      items NEQ $BLANK
    quantity GT 10
    items SPLIT ','
    {1} FULL_REPEAT $ANY
    status EQ 1
```
*/
export interface DslProgram {
  readonly type: DslAnalysisType;
  readonly name: string;
  /** Only for `eachOne`: optional pre-filter operations (same shape as main operations). */
  readonly filter?: readonly Operation[];
  readonly operations: readonly Operation[];
}

/**
@param sourceLine - Texto da linha DSL (trimmed), para diagnóstico / reason em falhas.
@param subject - Subject of the operation (column or reference).
@param transform - Optional transform operation.
@param operator - Operator of the operation.
*/
export interface Operation {
  /** Texto da linha DSL (trimmed), para diagnóstico / reason em falhas. */
  readonly sourceLine: string;
  readonly subject: Subject;
  readonly transform?: TransformDef;
  readonly operator?: OperatorDef;
}

export type Subject =
  | { readonly kind: 'column'; readonly name: string }
  | { readonly kind: 'reference'; readonly index: number };

export interface TransformDef {
  readonly kind: string;
  readonly params?: Readonly<Record<string, unknown>>;
}

export interface OperatorDef {
  readonly kind: string;
  readonly params?: Readonly<Record<string, unknown>>;
  /** For `GT 10`-style ops: right-hand side. */
  readonly rhs?: DslValue;
  /** For `IN a,b,c`. */
  readonly rhsList?: readonly DslValue[];
  /** For `SUM LT 10000`, `MAX_REPEAT GT 0.8`, etc. */
  readonly compare?: Comparison;
}

export interface Comparison {
  readonly op: 'gt' | 'lt' | 'eq' | 'neq' | 'lte' | 'gte';
  readonly value: DslValue;
}

export type DslValue =
  | { readonly kind: 'number'; readonly value: number }
  | { readonly kind: 'string'; readonly value: string }
  | { readonly kind: 'regex'; readonly pattern: string; readonly flags?: string }
  | { readonly kind: 'any' }
  | { readonly kind: 'blank' }
  | { readonly kind: 'list'; readonly values: readonly DslValue[] };
