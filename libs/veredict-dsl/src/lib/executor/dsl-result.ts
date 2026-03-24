export type DslRow = Record<string, unknown>;

/** Abstrai apenas a carga de linhas; sem dependência de tipos do domínio veredict. */
export interface DslDataSource {
  resolve(): Promise<readonly DslRow[]>;
}

/** Resultado por linha: passos do filtro (eachOne) e passos principais; sem rótulos de negócio. */
export interface DslRowEval {
  readonly rowKey: string;
  /** Linha original para permitir reindexação de output por coluna (ex.: `result.key`). */
  readonly row: DslRow;
  readonly filterStepResults: readonly unknown[];
  /** Paralelo a `filter` no programa (texto da linha por operação). */
  readonly filterSourceLines: readonly string[];
  /** Em `each` é sempre `true`; em `eachOne` indica se o bloco filter satisfez a conjunção de booleanos. */
  readonly filterSatisfied: boolean;
  readonly mainStepResults: readonly unknown[];
  /** Paralelo a `operations` principal (texto da linha por operação). */
  readonly mainSourceLines: readonly string[];
}

export type DslExecutionResult =
  | {
      readonly kind: 'rows';
      readonly programType: 'each' | 'eachOne';
      readonly rows: readonly DslRowEval[];
    }
  | {
      readonly kind: 'aggregate';
      readonly stepResults: readonly unknown[];
      /** Paralelo a cada operação do programa `all`. */
      readonly stepSourceLines: readonly string[];
    };

/** Regras de avaliação booleana da DSL (conjunção de passos). */
export class DslBooleanRules {
  /**
   * Conjunção (AND) de todos os passos que produzem boolean; se não houver booleanos, `true`.
   */
  static conjunction(stepResults: readonly unknown[]): boolean {
    const bools = stepResults.filter((r): r is boolean => typeof r === 'boolean');
    if (bools.length === 0) return true;
    return bools.every((b) => b === true);
  }

  /**
   * Para cada índice em que o passo produz boolean `false`, devolve o texto da linha correspondente.
   */
  static failedBooleanSourceLines(
    stepResults: readonly unknown[],
    sourceLines: readonly string[]
  ): string[] {
    const out: string[] = [];
    const n = Math.min(stepResults.length, sourceLines.length);
    for (let i = 0; i < n; i++) {
      const r = stepResults[i];
      if (typeof r === 'boolean' && r === false) {
        const line = sourceLines[i];
        if (line !== undefined && line !== '') out.push(line);
      }
    }
    return out;
  }
}

/** @deprecated Use {@link DslBooleanRules.conjunction}. */
export function booleanStepsConjunction(stepResults: readonly unknown[]): boolean {
  return DslBooleanRules.conjunction(stepResults);
}
