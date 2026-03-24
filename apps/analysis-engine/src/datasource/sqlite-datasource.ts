import type { DataSource } from '@veredict/core';
import Database from 'better-sqlite3';
import { ZodType, z } from 'zod';

export class SqliteDataSource<Schema extends ZodType>
  implements DataSource<z.infer<Schema>>
{
  private resolvedDatase: z.infer<Schema>[] = [];
  constructor(
    private readonly db: Database.Database,
    private readonly sql:string,
    private readonly schema: Schema
  ) {}

  async resolve(updated: boolean = true): Promise<z.infer<Schema>[]> {
    if(!updated && this.resolvedDatase.length > 0) {
      return this.resolvedDatase;
    }
    const rows =  this.db.prepare(this.sql).all();
    const data = rows.map((row) => this.schema.parse(row));
    this.resolvedDatase = data;
    return this.resolvedDatase;
  }
}