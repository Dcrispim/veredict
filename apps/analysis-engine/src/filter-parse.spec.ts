import { parseFilterDefinition } from './filter-parse';

describe('parseFilterDefinition', () => {
  it('parses AND with EQUALS and IN', () => {
    const f = parseFilterDefinition({
      conditions: [
        { analysis: 'cpf_review', operator: 'EQUALS', value: 'APPROVED' },
        { analysis: 'fraud_score', operator: 'IN', value: ['LOW', 'MEDIUM'] },
      ],
      logic: 'AND',
    });
    expect(f.logic).toBe('AND');
    expect(f.conditions).toHaveLength(2);
  });
});
