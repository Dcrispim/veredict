import { DslExecutor } from './dsl-executor';
import type { DslProgram } from '../ast';

describe('DslExecutor', () => {
  const executor = new DslExecutor();

  it('evaluates each with GT', async () => {
    const program: DslProgram = {
      type: 'each',
      name: 'T',
      operations: [
        {
          sourceLine: 'quantity GT 0',
          subject: { kind: 'column', name: 'quantity' },
          operator: { kind: 'gt', rhs: { kind: 'number', value: 0 } },
        },
      ],
    };
    const dataSource = {
      resolve: async () => [{ quantity: 5 }],
    };
    const result = await executor.execute(program, dataSource);
    expect(result.kind).toBe('rows');
    if (result.kind === 'rows') {
      expect(result.rows[0]?.row).toEqual({ quantity: 5 });
      expect(result.rows[0]?.mainStepResults[0]).toBe(true);
    }
  });
});
