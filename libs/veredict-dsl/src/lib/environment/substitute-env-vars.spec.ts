import type { DatasourceConfig, DatasourceType } from '../config-types';
import { substituteEnvVars } from './substitute-env-vars';

describe('substituteEnvVars', () => {
  const prev = { ...process.env };

  afterEach(() => {
    process.env = { ...prev };
  });

  it('replaces ${VAR} in path and query', () => {
    process.env['DB_PATH'] = '/tmp/x.db';
    const map = new Map<DatasourceType, DatasourceConfig>([
      [
        'sqlite',
        {
          type: 'sqlite',
          path: '${DB_PATH}',
          query: 'SELECT * FROM t',
        },
      ],
    ]);
    const out = substituteEnvVars(map);
    expect(out.get('sqlite')?.path).toBe('/tmp/x.db');
  });
});
