import * as fs from 'node:fs/promises';

import type { DslDataSource, DslRow } from '../executor/dsl-result';

/**
 * CSV minimal: primeira linha = cabeçalho, vírgula como separador, sem aspas aninhadas.
 */
export class CsvDslDataSource implements DslDataSource {
  constructor(private readonly filePath: string) {}

  async resolve(): Promise<readonly DslRow[]> {
    const raw = await fs.readFile(this.filePath, 'utf-8');
    const lines = raw.split(/\r?\n/).filter((l) => l.trim().length > 0);
    if (lines.length < 2) return [];
    const headers = lines[0]!.split(',').map((h) => h.trim());
    const out: DslRow[] = [];
    for (let i = 1; i < lines.length; i++) {
      const cells = lines[i]!.split(',').map((c) => c.trim());
      const row: DslRow = {};
      for (let j = 0; j < headers.length; j++) {
        const key = headers[j]!;
        row[key] = cells[j];
      }
      out.push(row);
    }
    return out;
  }
}
