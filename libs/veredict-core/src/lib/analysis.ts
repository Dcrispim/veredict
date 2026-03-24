import type { Decision } from './decision';

export interface Analysis {
  readonly results: ReadonlyMap<string, Decision>;
}

export function createAnalysis(results: ReadonlyMap<string, Decision> | Map<string, Decision>): Analysis {
  const copy = new Map(results);
  return {
    results: copy as ReadonlyMap<string, Decision>,
  };
}

export type AnalysisFn<T> = (row: T) => Decision;
export type AggregateFn<T> = (rows: T[]) => Decision;

export interface DataAnalysis<T> {
  runAll(aggregateFn: AggregateFn<T>): Promise<Analysis>;
  runEach(eachFn: AnalysisFn<T>): Promise<Analysis>;
  runEachOne(eachOneFn: AnalysisFn<T>): Promise<Analysis>;
}

export class AnalysisSet {
  private readonly analyses = new Map<string, Analysis>();

  set(name: string, analysis: Analysis): void {
    this.analyses.set(name, analysis);
  }

  get(name: string): Analysis | undefined {
    return this.analyses.get(name);
  }

  getAll(): ReadonlyMap<string, Analysis> {
    return new Map(this.analyses);
  }
}
