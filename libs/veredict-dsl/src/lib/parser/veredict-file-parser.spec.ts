import { parseveredictFile } from './veredict-file-parser';
import { DSLParseError } from '../dsl-parse-error';

describe('parseveredictFile', () => {
  it('parses datasource, each.<profile> analysis, and optional result', () => {
    const src = `
datasource: purchases
  type: sqlite
  query: SELECT * FROM purchases;
  schema:
    id: number
    quantity: number

each.purchases: T
  quantity LTE 2

result:
  T:
    true: ok
    false: bad
`;
    const doc = parseveredictFile(src);
    expect(doc.datasourceOrder).toEqual(['purchases']);
    expect(doc.datasources['purchases']?.query).toBe('SELECT * FROM purchases;');
    expect(doc.analyses).toHaveLength(1);
    expect(doc.analyses[0]?.name).toBe('T');
    expect(doc.analyses[0]?.program.type).toBe('each');
    expect(doc.outcomeMappings['T']).toEqual({
      trueLabel: 'ok',
      falseLabel: 'bad',
    });
    expect(doc.parentageMap['purchases']?.analyses).toHaveLength(1);
    expect(doc.parentageMap['purchases']?.analysisReferences).toEqual([]);
  });

  it('throws without datasource block', () => {
    expect(() =>
      parseveredictFile(`
each.x: X
  a GT 1
`)
    ).toThrow(DSLParseError);
  });

  it('assigns default analysis name when header name is empty', () => {
    const doc = parseveredictFile(`
datasource: shop
  type: sqlite
  query: SELECT 1;

each.shop:
  quantity GT 0
`);
    expect(doc.analyses[0]?.name).toBe('shop.analysis1');
  });

  it('accepts analysis with empty operation list', () => {
    const doc = parseveredictFile(`
datasource: shop
  type: sqlite
  query: SELECT 1 as id;
  schema:
    id: number

each.shop: EmptyOps
`);
    expect(doc.analyses).toHaveLength(1);
    expect(doc.analyses[0]?.name).toBe('EmptyOps');
    expect(doc.analyses[0]?.program.operations).toEqual([]);
  });

  it('merges multiple result: blocks into one outcomeMappings', () => {
    const doc = parseveredictFile(`
datasource: shop
  type: sqlite
  query: SELECT 1;

each.shop: A
  x GT 1

each.shop: B
  y GT 1

result:
  A:
    true: ok
    false: bad

result:
  B:
    true: y
    false: n
`);
    expect(doc.outcomeMappings['A']).toEqual({ trueLabel: 'ok', falseLabel: 'bad' });
    expect(doc.outcomeMappings['B']).toEqual({ trueLabel: 'y', falseLabel: 'n' });
  });

  it('throws when the same analysis appears in two result: blocks', () => {
    expect(() =>
      parseveredictFile(`
datasource: shop
  type: sqlite
  query: SELECT 1;

each.shop: A
  x GT 1

result:
  A:
    true: ok
    false: bad

result:
  A:
    true: y
    false: n
`)
    ).toThrow(/duplicate result mapping/);
  });
});
