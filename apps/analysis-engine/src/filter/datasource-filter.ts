import type {
  AnalysisSet,
  DataSource,
  FilterCondition,
  FilterDefinition,
} from '@veredict/core';

export class DataSourceFilter<T> implements DataSource<T> {
  constructor(
    private readonly upstream: DataSource<T>,
    private readonly analysisSet: AnalysisSet,
    private readonly filterDef: FilterDefinition,
    private readonly rowKey: (row: T) => string
  ) {}

  async resolve(): Promise<T[]> {
    const data = await this.upstream.resolve();
    return data.filter((row) => this.matches(row));
  }

  private matches(row: T): boolean {
    const key = this.rowKey(row);
    const { conditions, logic } = this.filterDef;
    const parts = conditions.map((c) => this.evalCondition(key, c));
    if (logic === 'AND') {
      return parts.every(Boolean);
    }
    return parts.some(Boolean);
  }

  private evalCondition(rowKey: string, cond: FilterCondition): boolean {
    const analysis = this.analysisSet.get(cond.analysis);
    if (!analysis) {
      return false;
    }
    const decision = analysis.results.get(rowKey);
    if (!decision) {
      return false;
    }
    const v = decision.outcome;
    if (cond.operator === 'EQUALS') {
      return String(v) === String(cond.value);
    }
    if (cond.operator === 'IN') {
      if (!Array.isArray(cond.value)) {
        return false;
      }
      return cond.value.map(String).includes(String(v));
    }
    return false;
  }
}
