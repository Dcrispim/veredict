import { AnalysisSet, createAnalysis } from '@veredict/core';
import type { Decision } from '@veredict/core';
import { MaterializedDataSource } from '../datasource/materialized-datasource';
import { DataSourceFilter } from './datasource-filter';

describe('DataSourceFilter', () => {
  it('filters rows with AND', async () => {
    const rows = [
      { _id: 1, x: 'a' },
      { _id: 2, x: 'b' },
    ];
    const ds = new MaterializedDataSource(rows);
    const set = new AnalysisSet();
    const m1 = new Map<string, Decision>([
      ['1', { outcome: 'APPROVED' }],
      ['2', { outcome: 'REJECTED' }],
    ]);
    const m2 = new Map<string, Decision>([
      ['1', { outcome: 'LOW' }],
      ['2', { outcome: 'LOW' }],
    ]);
    set.set('cpf_review', createAnalysis(m1));
    set.set('fraud_score', createAnalysis(m2));

    const filtered = new DataSourceFilter(
      ds,
      set,
      {
        conditions: [
          { analysis: 'cpf_review', operator: 'EQUALS', value: 'APPROVED' },
          { analysis: 'fraud_score', operator: 'IN', value: ['LOW', 'MEDIUM'] },
        ],
        logic: 'AND',
      },
      (r) => String(r['_id'])
    );

    const out = await filtered.resolve();
    expect(out).toHaveLength(1);
    expect(out[0]['_id']).toBe(1);
  });
});
