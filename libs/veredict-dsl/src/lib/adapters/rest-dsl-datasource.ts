import type { DslDataSource, DslRow } from '../executor/dsl-result';
import type { z } from 'zod';

/** GET JSON array; opcionalmente headers em `config.headers`. */
export class RestDslDataSource implements DslDataSource {
  constructor(
    private readonly url: string,
    private readonly schema: z.ZodType<Record<string, unknown>>,
    private readonly headers?: Readonly<Record<string, string>>
  ) {}

  async resolve(): Promise<readonly DslRow[]> {
    const res = await fetch(this.url, {
      method: 'GET',
      headers: this.headers as Record<string, string> | undefined,
    });
    if (!res.ok) {
      throw new Error(`REST datasource failed: ${res.status} ${res.statusText}`);
    }
    const data = (await res.json()) as unknown;
    if (!Array.isArray(data)) {
      throw new Error('REST datasource must return a JSON array of objects');
    }
    return data.map((row) => this.schema.parse(row));
  }
}
