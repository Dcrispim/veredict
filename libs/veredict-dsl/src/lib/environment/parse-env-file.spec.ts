import { parseEnvFile } from './parse-env-file';
import { DSLParseError } from '../dsl-parse-error';

describe('parseEnvFile', () => {
  it('parses blocks keyed by datasource type (sqlite + rest)', () => {
    const src = `
datasource: sqlite
  path: ./data.db

datasource: rest
  url: https://x.com
`;
    const m = parseEnvFile(src);
    expect(m.size).toBe(2);
    expect(m.get('sqlite')).toEqual({
      type: 'sqlite',
      path: './data.db',
    });
    expect(m.get('rest')).toEqual({
      type: 'rest',
      url: 'https://x.com',
    });
  });

  it('rejects duplicate type', () => {
    expect(() =>
      parseEnvFile(`
datasource: sqlite
  path: /a.db
datasource: sqlite
  path: /b.db
`)
    ).toThrow(DSLParseError);
  });

  it('rejects invalid header name (legacy profile name)', () => {
    expect(() =>
      parseEnvFile(`
datasource: cpf_data
  type: sqlite
  path: ./x.db
`)
    ).toThrow(DSLParseError);
  });

  it('throws on unknown top-level line', () => {
    expect(() => parseEnvFile('foo: bar')).toThrow(DSLParseError);
  });

  it('throws on sqlite without path', () => {
    expect(() =>
      parseEnvFile(`
datasource: sqlite
  query: SELECT 1
`)
    ).toThrow(DSLParseError);
  });
});
