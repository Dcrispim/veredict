import { type Analysis, type Decision, createAnalysis } from '@veredict/core';
import { readJsonFile } from '@veredict/io';
import type { Row } from './automated-analysis';

function rowId(row: Row): string {
  return String(row['_id'] ?? '');
}

/**
 * JSON shape: { "<rowId>": { "<analysisName>": "<outcome>", ... }, ... }
 */
export class HumanAnalysisFromFile {
  constructor(
    private readonly filePath: string,
    private readonly analysisName: string
  ) {}

  async run(data: Row[]): Promise<Analysis> {
    const raw = readJsonFile(this.filePath) as Record<
      string,
      Record<string, string>
    >;
    const results = new Map<string, Decision>();
    for (const row of data) {
      const id = rowId(row);
      const rowDecisions = raw[id];
      const outcome =
        rowDecisions?.[this.analysisName] ??
        rowDecisions?.[this.analysisName.toLowerCase()] ??
        'PENDING';
      results.set(id, { outcome });
    }
    return createAnalysis(results);
  }
}
