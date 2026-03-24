import { expandQueryPlaceholders, formatSqlListForIn } from './query-placeholder-expand';

describe('formatSqlListForIn', () => {
  it('uses empty-set pattern when there are no keys', () => {
    expect(formatSqlListForIn([])).toBe('SELECT NULL WHERE 0');
  });

  it('quotes non-numeric keys', () => {
    expect(formatSqlListForIn(['a', 'b'])).toBe(`'a', 'b'`);
  });

  it('escapes single quotes in string keys', () => {
    expect(formatSqlListForIn(["O'Brien"])).toBe(`'O''Brien'`);
  });

  it('passes through numeric-looking keys without quotes', () => {
    expect(formatSqlListForIn(['1', '2'])).toBe('1, 2');
  });
});

describe('expandQueryPlaceholders', () => {
  const store = new Map([
    ['First', { trueKeys: ['1', '2'], falseKeys: ['3'] }],
  ]);

  it('replaces ${Name} with true branch by default', () => {
    expect(expandQueryPlaceholders('IN (${First})', store)).toBe('IN (1, 2)');
  });

  it('replaces ${Name.true} and ${Name.false}', () => {
    expect(expandQueryPlaceholders('a IN (${First.true}) b IN (${First.false})', store)).toBe(
      'a IN (1, 2) b IN (3)'
    );
  });

  it('uses empty IN list pattern when branch is empty', () => {
    const empty = new Map([['X', { trueKeys: [], falseKeys: [] }]]);
    expect(expandQueryPlaceholders('IN (${X})', empty)).toBe('IN (SELECT NULL WHERE 0)');
  });
});
