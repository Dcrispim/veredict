import { DSLParseError } from '../dsl-parse-error';
import { DslParser } from './dsl-parser';

describe('DslParser', () => {
  const parser = new DslParser();

  it('parses each with two comparisons', () => {
    const dsl = `each: AnaliseVendas
    quantidade GT 10
    status EQ 1`;
    const p = parser.parse(dsl);
    expect(p.type).toBe('each');
    expect(p.name).toBe('AnaliseVendas');
    expect(p.operations).toHaveLength(2);
    expect(p.operations[0].subject).toEqual({ kind: 'column', name: 'quantidade' });
    expect(p.operations[0].operator?.kind).toBe('gt');
    expect(p.operations[1].operator?.kind).toBe('eq');
  });

  it('parses quoted column name as subject (special characters)', () => {
    const p = parser.parse(`each: CpfsEmAnalises
    'count(*)' GT 10`);
    expect(p.operations[0].subject).toEqual({ kind: 'column', name: 'count(*)' });
    expect(p.operations[0].operator?.kind).toBe('gt');
    const p2 = parser.parse(`each: X
    "sum(x)" LT 5`);
    expect(p2.operations[0].subject).toEqual({ kind: 'column', name: 'sum(x)' });
  });

  it('parses SPLIT and MAX_REPEAT', () => {
    const dsl = `each: ItensRepetidos
    items SPLIT ','
    {0} MAX_REPEAT GT 0.8`;
    const p = parser.parse(dsl);
    expect(p.operations[0].transform?.kind).toBe('split');
    expect(p.operations[1].subject).toEqual({ kind: 'reference', index: 0 });
    expect(p.operations[1].operator?.kind).toBe('maxRepeat');
    expect(p.operations[1].operator?.compare?.op).toBe('gt');
  });

  it('parses named tag and named reference in same analysis', () => {
    const dsl = `each: CpfsEmAnalises
    @list_awards:'group_concat(i.name)' SPLIT ','
    {list_awards} MAX_REPEAT GT 0.2`;
    const p = parser.parse(dsl);
    expect(p.operations).toHaveLength(2);
    expect(p.operations[0].subject).toEqual({ kind: 'column', name: 'group_concat(i.name)' });
    expect(p.operations[1].subject).toEqual({ kind: 'reference', index: 0 });
    expect(p.operations[1].operator?.kind).toBe('maxRepeat');
  });

  it('rejects duplicate operation tags in the same analysis', () => {
    expect(() =>
      parser.parse(`each: X
    @a:items SPLIT ','
    @a:status EQ 1`)
    ).toThrow(/Duplicate operation tag/);
  });

  it('rejects invalid tag syntax when spaces exist in @name:', () => {
    expect(() =>
      parser.parse(`each: X
    @bad_tag :items SPLIT ','
    {0} FULL_REPEAT $ANY`)
    ).toThrow(/Invalid operation tag syntax/);
  });

  it('parses all with SUM LT', () => {
    const dsl = `all: SomaTotal
    quantidade SUM LT 10000`;
    const p = parser.parse(dsl);
    expect(p.type).toBe('all');
    expect(p.operations[0].operator?.kind).toBe('sum');
    expect(p.operations[0].operator?.compare?.op).toBe('lt');
  });

  it('parses eachOne with filter and $BLANK', () => {
    const dsl = `eachOne: AnaliseVendas
    filter:
        status NEQ 9
        items NEQ $BLANK
    quantity GT 10
    items SPLIT ','
    {1} FULL_REPEAT $ANY
    status EQ 1`;
    const p = parser.parse(dsl);
    expect(p.type).toBe('eachOne');
    expect(p.filter).toHaveLength(2);
    expect(p.filter?.[0].operator?.kind).toBe('neq');
    expect(p.filter?.[1].operator?.rhs?.kind).toBe('blank');
    expect(p.operations).toHaveLength(4);
  });

  it('rejects filter on each', () => {
    const dsl = `each: X
    filter:
        a GT 1
    b GT 2`;
    expect(() => parser.parse(dsl)).toThrow(/eachOne/);
  });

  it('rejects when no operation produces a boolean', () => {
    expect(() =>
      parser.parse(`each: X
    items SPLIT ','`)
    ).toThrow(DSLParseError);
    expect(() =>
      parser.parse(`each: X
    items SPLIT ','`)
    ).toThrow(/boolean/);
  });

  it('rejects MAX_REPEAT without comparison as sole boolean candidate', () => {
    expect(() =>
      parser.parse(`each: X
    items SPLIT ','
    {0} MAX_REPEAT`)
    ).toThrow(DSLParseError);
  });

  it('accepts SPLIT followed by FULL_REPEAT', () => {
    const p = parser.parse(`each: X
    items SPLIT ','
    {0} FULL_REPEAT $ANY`);
    expect(p.operations).toHaveLength(2);
  });

  it('eachOne filter must include a boolean-producing operation', () => {
    expect(() =>
      parser.parse(`eachOne: X
    filter:
        items SPLIT ','
    status EQ 1`)
    ).toThrow(DSLParseError);
    expect(() =>
      parser.parse(`eachOne: X
    filter:
        items SPLIT ','
    status EQ 1`)
    ).toThrow(/filter/);
  });
});
