import { AnalysisSet, createAnalysis } from '@veredict/core';
import type { Decision } from '@veredict/core';

export type SerializedAnalyses = Record<string, Record<string, string>>;

export function loadAnalysisSetFromSerialized(
  data: SerializedAnalyses
): AnalysisSet {
  const set = new AnalysisSet();
  for (const [analysisName, rowMap] of Object.entries(data)) {
    const results = new Map<string, Decision>();
    for (const [rowId, outcome] of Object.entries(rowMap)) {
      results.set(rowId, { outcome });
    }
    set.set(analysisName, createAnalysis(results));
  }
  return set;
}
