import * as fs from 'node:fs/promises';

import type { DslDataSource, DslRow } from '../executor/dsl-result';

/** Lê um ficheiro JSON cujo root é um array de objetos. */
export class JsonArrayDslDataSource implements DslDataSource {
  constructor(private readonly filePath: string) {}

  async resolve(): Promise<readonly DslRow[]> {
    const raw = await fs.readFile(this.filePath, 'utf-8');
    const data = JSON.parse(raw) as unknown;
    if (!Array.isArray(data)) {
      throw new Error('JSON datasource must be an array of objects');
    }
    return data.map((row) => {
      if (row === null || typeof row !== 'object' || Array.isArray(row)) {
        throw new Error('JSON datasource must be an array of objects');
      }
      return row as DslRow;
    });
  }
}
