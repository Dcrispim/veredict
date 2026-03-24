import type { Analysis } from '@veredict/core';
import {
  buildDataSource,
  DslRuntime,
  ensureDefaultDataSourcesRegistered,
  SqliteDslDataSource,
} from '@veredict/dsl';
import { dslExecutionResultToAnalysis } from './dsl-to-analysis';

export const PURCHASE_SQL = 'SELECT * FROM purchases';

const PURCHASE_SCHEMA = {
  id: 'number',
  user_id: 'number',
  product_id: 'number',
  quantity: 'number',
  total_price: 'number',
  provider_key: 'string',
  method_key: 'string',
  status: 'number',
} as const;

/** DSL equivalente ao POC anterior: suspeito se quantidade > 10 (linha aprovada se quantidade LTE 10). */
export const PURCHASE_ANALYSIS_DSL = `
each: PurchasePOC
    quantity GT 10
    items SPLIT ','
    {1} FULL_REPEAT $ANY
`;

/** POC: executa a DSL sobre `purchases` e devolve um `Analysis` (decisão por `id`). */
export async function runPurchaseAnalysis(dbPath: string): Promise<Analysis> {
  ensureDefaultDataSourcesRegistered();
  const dataSource = buildDataSource(
    { type: 'sqlite', path: dbPath, query: PURCHASE_SQL },
    { query: PURCHASE_SQL, schema: PURCHASE_SCHEMA }
  );
  try {
    const dslResult = await new DslRuntime().run(PURCHASE_ANALYSIS_DSL, dataSource);
    return dslExecutionResultToAnalysis(dslResult);
  } finally {
    if (dataSource instanceof SqliteDslDataSource) {
      dataSource.close();
    }
  }
}
