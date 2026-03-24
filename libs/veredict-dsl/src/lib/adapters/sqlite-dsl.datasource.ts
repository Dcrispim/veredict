import Database from 'better-sqlite3';
import type { z } from 'zod';

import type { DslDataSource, DslRow } from '../executor/dsl-result';

export class SqliteDslDataSource implements DslDataSource {
  constructor(
    private readonly db: Database.Database,
    private readonly sql: string,
    private readonly schema: z.ZodType<Record<string, unknown>>
  ) {}

  async resolve(): Promise<readonly DslRow[]> {
    const rows = this.db.prepare(this.sql).all() as Record<string, unknown>[];
    return rows.map((row) => this.schema.parse(row));
  }

  close(): void {
    this.db.close();
  }
}
