import { parseDatasetSchema, parseDatasetSchemas } from './schema';
import { applyMask, defaultMaskHandlers } from './masks';

describe('parseDatasetSchema', () => {
  it('parses a valid schema', () => {
    const s = parseDatasetSchema({
      table: 't',
      fields: {
        a: { type: 'string' },
        b: { type: 'enum', enumValues: ['X', 'Y'] },
      },
    });
    expect(s.table).toBe('t');
    expect(s.fields['b'].type).toBe('enum');
  });

  it('parseDatasetSchemas accepts a single object or array', () => {
    const one = parseDatasetSchemas({
      table: 'a',
      fields: { x: { type: 'string' } },
    });
    expect(one).toHaveLength(1);
    expect(one[0].table).toBe('a');

    const two = parseDatasetSchemas([
      { table: 't1', fields: { a: { type: 'string' } } },
      { table: 't2', fields: { b: { type: 'integer' } } },
    ]);
    expect(two).toHaveLength(2);
    expect(two[1].table).toBe('t2');
  });

  it('parses integer, decimal, FK, and autoincrement PK', () => {
    const s = parseDatasetSchema({
      table: 'purchases',
      fields: {
        id: { type: 'integer', primaryKey: true, autoIncrement: true },
        user_id: { type: 'integer', foreignKey: 'users.id' },
        total_price: { type: 'decimal' },
        status: { type: 'number' },
      },
    });
    expect(s.fields['id'].type).toBe('integer');
    if (s.fields['user_id'].type === 'integer') {
      expect(s.fields['user_id'].foreignKey).toBe('users.id');
    }
    expect(s.fields['total_price'].type).toBe('decimal');
  });
});

describe('applyMask', () => {
  it('applies cpf_mask', () => {
    const v = applyMask('12345678909', 'cpf_mask', defaultMaskHandlers);
    expect(v).toBe('***.***.789-09');
  });

  it('returns raw when mask unknown', () => {
    expect(applyMask('x', 'no_such', defaultMaskHandlers)).toBe('x');
  });
});
