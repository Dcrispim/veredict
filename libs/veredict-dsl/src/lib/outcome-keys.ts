import type { AnalysisOutcomeMapping } from './config-types';
import type { DslExecutionResult } from './executor/dsl-result';
import { DslBooleanRules } from './executor/dsl-result';

export interface DslToAnalysisLabels {
  readonly pass: string;
  readonly fail: string;
  readonly filterExcluded: string;
}

function reasonFromFailedLines(lines: string[]): string | undefined {
  if (lines.length === 0) return undefined;
  return lines[0]?.replace(/"/g, "'");
}

export function labelsForAnalysis(
  analysisName: string,
  outcomeMappings: Readonly<Record<string, AnalysisOutcomeMapping>>
): DslToAnalysisLabels {
  const m = outcomeMappings[analysisName];
  if (m) {
    return {
      pass: m.trueLabel,
      fail: m.falseLabel,
      filterExcluded: 'skipped',
    };
  }
  return {
    pass: `${analysisName}.true`,
    fail: `${analysisName}.false`,
    filterExcluded: 'skipped',
  };
}

/**
 * Mapa resultado → rótulos (sem dependência de `@veredict/core`).
 */
function outcomeDecisionsToMap(
  result: DslExecutionResult,
  labels: DslToAnalysisLabels
): Map<string, { outcome: string; reason?: string }> {
  if (result.kind === 'aggregate') {
    const ok = DslBooleanRules.conjunction(result.stepResults);
    const failed = DslBooleanRules.failedBooleanSourceLines(
      result.stepResults,
      result.stepSourceLines
    );
    return new Map<string, { outcome: string; reason?: string }>([
      [
        'aggregate',
        {
          outcome: ok ? labels.pass : labels.fail,
          reason: ok ? undefined : reasonFromFailedLines(failed),
        },
      ],
    ]);
  }

  const map = new Map<string, { outcome: string; reason?: string }>();
  for (const row of result.rows) {
    if (result.programType === 'eachOne' && !row.filterSatisfied) {
      const failedFilter = DslBooleanRules.failedBooleanSourceLines(
        row.filterStepResults,
        row.filterSourceLines
      );
      map.set(row.rowKey, {
        outcome: labels.filterExcluded,
        reason: reasonFromFailedLines(failedFilter),
      });
      continue;
    }
    const ok = DslBooleanRules.conjunction(row.mainStepResults);
    const failedMain = DslBooleanRules.failedBooleanSourceLines(
      row.mainStepResults,
      row.mainSourceLines
    );
    map.set(row.rowKey, {
      outcome: ok ? labels.pass : labels.fail,
      reason: ok ? undefined : reasonFromFailedLines(failedMain),
    });
  }
  return map;
}

/**
 * Chaves de saída por ramo true/false (valores da coluna `key` em `result:` quando definida).
 */
export function collectOutcomeKeys(
  result: DslExecutionResult,
  labels: DslToAnalysisLabels,
  keyColumn: string | undefined
): { trueKeys: string[]; falseKeys: string[] } {
  const decisions = outcomeDecisionsToMap(result, labels);
  const trueKeys: string[] = [];
  const falseKeys: string[] = [];
  const rowKeyToOutput = new Map<string, string>();
  if (result.kind === 'rows' && keyColumn) {
    for (const row of result.rows) {
      const v = row.row[keyColumn];
      if (v !== undefined && v !== null) {
        rowKeyToOutput.set(row.rowKey, String(v));
      }
    }
  }
  for (const [rawKey, v] of decisions.entries()) {
    const k = rowKeyToOutput.get(rawKey) ?? rawKey;
    if (v.outcome === labels.pass) {
      trueKeys.push(k);
    } else if (v.outcome === labels.fail) {
      falseKeys.push(k);
    }
  }
  return { trueKeys, falseKeys };
}
