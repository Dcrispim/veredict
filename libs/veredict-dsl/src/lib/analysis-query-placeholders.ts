import type { DslValue, Operation } from './ast';
import type { VeredictAnalysisEntry, VeredictDatasourceSpec } from './config-types';
import { DSLParseError } from './dsl-parse-error';

export type PlaceholderBranch = 'true' | 'false' | 'default';

export interface ParsedAnalysisPlaceholder {
  readonly analysisName: string;
  readonly branch: PlaceholderBranch;
}

const PLACEHOLDER_INNER = /^([a-zA-Z_][a-zA-Z0-9_]*)(\.(true|false))?$/;

export function parsePlaceholderInner(inner: string): ParsedAnalysisPlaceholder | null {
  const t = inner.trim();
  const m = PLACEHOLDER_INNER.exec(t);
  if (!m) return null;
  const name = m[1]!;
  const br = m[3];
  if (br === 'true' || br === 'false') {
    return { analysisName: name, branch: br };
  }
  return { analysisName: name, branch: 'default' };
}

/**
 * Valida `${Nome}` / `${Nome.true}` / `${Nome.false}` nas queries dos datasources:
 * análise referenciada existe e aparece antes da análise atual no ficheiro.
 */
export function validateAnalysisQueryPlaceholders(
  datasources: Readonly<Record<string, VeredictDatasourceSpec>>,
  analyses: readonly VeredictAnalysisEntry[]
): void {
  const orderByName = new Map(analyses.map((a) => [a.name, a.fileOrder]));
  for (const a of analyses) {
    const spec = datasources[a.connectionProfile];
    if (!spec) continue;
    const q = spec.query ?? '';
    const re = /\$\{([^}]+)\}/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(q)) !== null) {
      const inner = m[1]!.trim();
      const p = parsePlaceholderInner(inner);
      if (!p) {
        throw new DSLParseError(
          `Invalid analysis placeholder \${${inner}} in datasource "${a.connectionProfile}" query`,
          a.headerLineNumber,
          1
        );
      }
      if (!orderByName.has(p.analysisName)) {
        throw new DSLParseError(
          `query references unknown analysis "${p.analysisName}" (datasource "${a.connectionProfile}")`,
          a.headerLineNumber,
          1
        );
      }
      const refOrder = orderByName.get(p.analysisName)!;
      if (refOrder >= a.fileOrder) {
        throw new DSLParseError(
          `analysis "${p.analysisName}" must appear before "${a.name}" in the file (placeholder in datasource "${a.connectionProfile}")`,
          a.headerLineNumber,
          1
        );
      }
    }
  }
}

function placeholderFromDslValue(v: DslValue): ParsedAnalysisPlaceholder | null {
  if (v.kind !== 'string') return null;
  const t = v.value.trim();
  if (!t.startsWith('${') || !t.endsWith('}')) return null;
  return parsePlaceholderInner(t.slice(2, -1));
}

function validateOperationPlaceholders(
  operation: Operation,
  analysis: VeredictAnalysisEntry,
  orderByName: ReadonlyMap<string, number>
): void {
  const refs: ParsedAnalysisPlaceholder[] = [];
  const op = operation.operator;
  if (!op) return;
  if (op.rhs) {
    const p = placeholderFromDslValue(op.rhs);
    if (p) refs.push(p);
  }
  if (op.rhsList) {
    for (const v of op.rhsList) {
      const p = placeholderFromDslValue(v);
      if (p) refs.push(p);
    }
  }
  if (op.compare) {
    const p = placeholderFromDslValue(op.compare.value);
    if (p) refs.push(p);
  }
  for (const p of refs) {
    if (!orderByName.has(p.analysisName)) {
      throw new DSLParseError(
        `analysis "${analysis.name}" references unknown analysis "${p.analysisName}" in operator arguments`,
        analysis.headerLineNumber,
        1
      );
    }
    const refOrder = orderByName.get(p.analysisName)!;
    if (refOrder >= analysis.fileOrder) {
      throw new DSLParseError(
        `analysis "${p.analysisName}" must appear before "${analysis.name}" in the file (placeholder in operator arguments)`,
        analysis.headerLineNumber,
        1
      );
    }
  }
}

/**
 * Valida placeholders `${Nome}` / `${Nome.true}` / `${Nome.false}` em argumentos
 * de operadores de análises (rhs, rhsList e compare.value).
 */
export function validateAnalysisOperatorPlaceholders(
  analyses: readonly VeredictAnalysisEntry[]
): void {
  const orderByName = new Map(analyses.map((a) => [a.name, a.fileOrder]));
  for (const analysis of analyses) {
    for (const op of analysis.program.filter ?? []) {
      validateOperationPlaceholders(op, analysis, orderByName);
    }
    for (const op of analysis.program.operations) {
      validateOperationPlaceholders(op, analysis, orderByName);
    }
  }
}
