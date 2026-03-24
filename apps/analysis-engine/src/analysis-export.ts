import type { Analysis } from '@veredict/core';

/** Serializes analyses keyed by row id to a plain JSON object. */
export function analysisToRowOutcomeMap(
  analysis: Analysis
): Record<string, string> {
  const o: Record<string, string> = {};
  for (const [k, v] of analysis.results.entries()) {
    o[k] = v.outcome;
  }
  return o;
}

export type ExportableAnalyses = Record<string, Record<string, string>>;

export function exportAnalysesToJson(
  pairs: Record<string, Analysis>
): ExportableAnalyses {
  const out: ExportableAnalyses = {};
  for (const [name, analysis] of Object.entries(pairs)) {
    out[name] = analysisToRowOutcomeMap(analysis);
  }
  return out;
}
