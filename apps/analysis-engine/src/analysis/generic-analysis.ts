import type {
  AggregateFn,
  Analysis,
  AnalysisFn,
  DataAnalysis,
  Decision,
} from '@veredict/core';
import { createAnalysis } from '@veredict/core';
import type { DataSource } from '@veredict/core';
import type { ZodType } from 'zod';
import type { z } from 'zod';

export class GenericAnalysis<Schema extends ZodType>
  implements DataAnalysis<z.infer<Schema>>
{
  constructor(private readonly dataSource: DataSource<z.infer<Schema>>) {}

  async runAll(aggregateFn: AggregateFn<z.infer<Schema>>): Promise<Analysis> {
    const data = await this.dataSource.resolve();
    const result = aggregateFn(data);
    const results = new Map<string, Decision>();
    results.set('aggregate', result);
    return createAnalysis(results);
  }

  async runEach(eachFn: AnalysisFn<z.infer<Schema>>): Promise<Analysis> {
    const data = await this.dataSource.resolve();
    const results = new Map<string, Decision>();
    for (const row of data) {
      const id = (row as { id: unknown }).id;
      results.set(String(id), eachFn(row));
    }
    return createAnalysis(results);
  }

  async runEachOne(eachOneFn: AnalysisFn<z.infer<Schema>>): Promise<Analysis> {
    return this.runEach(eachOneFn);
  }

  fromDataSource(
    dataSource: DataSource<z.infer<Schema>>
  ): GenericAnalysis<Schema> {
    return new GenericAnalysis<Schema>(dataSource);
  }
}
