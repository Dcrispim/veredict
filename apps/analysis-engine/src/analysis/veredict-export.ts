import type { VeredictRunResult } from '@veredict/dsl';
import { labelsForAnalysis } from '@veredict/dsl';
import { dslExecutionResultToAnalysis } from './dsl-to-analysis';

/**
 * Agrega saídas de todas as análises: `causes` + chaves de outcome (rótulos do `result:`).
 */
export function veredictRunToFlatExport(run: VeredictRunResult): Record<string, unknown> {
  const { document, runs } = run;
  const causeSets = new Map<string, Set<string>>();
  const outcomeBuckets = new Map<string, Set<string>>();

  // Always expose configured result labels, even when empty.
  for (const mapping of Object.values(document.outcomeMappings)) {
    if (!outcomeBuckets.has(mapping.trueLabel)) {
      outcomeBuckets.set(mapping.trueLabel, new Set<string>());
    }
    if (!outcomeBuckets.has(mapping.falseLabel)) {
      outcomeBuckets.set(mapping.falseLabel, new Set<string>());
    }
  }

  for (const r of runs) {
    const keyColumn = document.outcomeMappings[r.analysisName]?.keyColumn;
    const rowKeyToOutputKey = new Map<string, string>();
    if (r.result.kind === 'rows' && keyColumn) {
      for (const row of r.result.rows) {
        const keyValue = row.row[keyColumn];
        if (keyValue !== undefined && keyValue !== null) {
          rowKeyToOutputKey.set(row.rowKey, String(keyValue));
        }
      }
    }

    const labels = labelsForAnalysis(r.analysisName, document.outcomeMappings);
    const analysis = dslExecutionResultToAnalysis(r.result, labels);
    for (const [rawKey, v] of analysis.results.entries()) {
      const k = rowKeyToOutputKey.get(rawKey) ?? rawKey;
      if (v.reason) {
        if (!causeSets.has(v.reason)) {
          causeSets.set(v.reason, new Set<string>());
        }
        causeSets.get(v.reason)!.add(k);
      }
      if (!outcomeBuckets.has(v.outcome)) {
        outcomeBuckets.set(v.outcome, new Set<string>());
      }
      outcomeBuckets.get(v.outcome)!.add(k);
    }
  }

  const out: Record<string, unknown> = {
    causes: {} as Record<string, string[]>,
  };
  const causes = out.causes as Record<string, string[]>;

  for (const [reason, keys] of causeSets.entries()) {
    causes[reason] = Array.from(keys);
  }

  for (const [outcome, keys] of outcomeBuckets.entries()) {
    out[outcome] = Array.from(keys);
  }

  return out;
}
