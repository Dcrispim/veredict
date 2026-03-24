import { AnalysisSet, createAnalysis } from './analysis';
import type { Decision } from './decision';

describe('AnalysisSet', () => {
  it('stores and retrieves analyses', () => {
    const set = new AnalysisSet();
    const m = new Map<string, Decision>([['1', { outcome: 'OK' }]]);
    set.set('a', createAnalysis(m));
    expect(set.get('a')?.results.get('1')?.outcome).toBe('OK');
  });
});
