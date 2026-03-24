import { Client } from 'pg';
import type { z } from 'zod';

import type { DslDataSource, DslRow } from '../executor/dsl-result';

export class PostgresDslDataSource implements DslDataSource {
  private readonly client: Client;

  constructor(
    host: string,
    port: number,
    user: string,
    password: string,
    database: string,
    private readonly sql: string,
    private readonly schema: z.ZodType<Record<string, unknown>>
  ) {
    this.client = new Client({
      host,
      port,
      user,
      password,
      database,
    });
  }

  async resolve(): Promise<readonly DslRow[]> {
    await this.client.connect();
    try {
      const result = await this.client.query(this.sql);
      const rows = result.rows as Record<string, unknown>[];
      return rows.map((row) => this.schema.parse(row));
    } finally {
      await this.client.end();
    }
  }
}
