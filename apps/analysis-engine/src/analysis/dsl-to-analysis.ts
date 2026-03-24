import { createAnalysis, type Analysis, type Decision } from '@veredict/core';
import { DslBooleanRules, type DslExecutionResult } from '@veredict/dsl';

export interface DslToAnalysisLabels {
  readonly pass: string;
  readonly fail: string;
  readonly filterExcluded: string;
}

const defaultLabels: DslToAnalysisLabels = {
  pass: 'approved',
  fail: 'suspect',
  filterExcluded: 'skipped',
};

function reasonFromFailedLines(lines: string[]): string | undefined {
  if (lines.length === 0) return undefined;
  return lines[0]?.replace(/"/g, "'");
}

export function dslExecutionResultToAnalysis(
  result: DslExecutionResult,
  labels: DslToAnalysisLabels = defaultLabels
): Analysis {
  if (result.kind === 'aggregate') {
    const ok = DslBooleanRules.conjunction(result.stepResults);
    const failed = DslBooleanRules.failedBooleanSourceLines(
      result.stepResults,
      result.stepSourceLines
    );
    return createAnalysis(
      new Map<string, Decision>([
        [
          'aggregate',
          {
            outcome: ok ? labels.pass : labels.fail,
            reason: ok ? undefined : reasonFromFailedLines(failed),
          },
        ],
      ])
    );
  }

  const map = new Map<string, Decision>();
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
  return createAnalysis(map);
}
