import Database from 'better-sqlite3';
import * as fs from 'node:fs/promises';
import { tmpdir } from 'node:os';
import * as path from 'node:path';

import { runveredictFile } from './run-veredict-file';

describe('runveredictFile (integration)', () => {
  const prevDir = process.env['veredict_CONFIG_DIR'];

  afterEach(() => {
    if (prevDir === undefined) {
      delete process.env['veredict_CONFIG_DIR'];
    } else {
      process.env['veredict_CONFIG_DIR'] = prevDir;
    }
  });

  it('runs end-to-end with sqlite', async () => {
    const dir = await fs.mkdtemp(path.join(tmpdir(), 'veredict-dsl-e2e-'));
    process.env['veredict_CONFIG_DIR'] = dir;

    const dbPath = path.join(dir, 't.db');
    const db = new Database(dbPath);
    try {
      db.exec(`
        CREATE TABLE purchases (id INTEGER PRIMARY KEY, quantity INTEGER);
        INSERT INTO purchases (id, quantity) VALUES (1, 1), (2, 5);
      `);
    } finally {
      db.close();
    }

    await fs.writeFile(
      path.join(dir, '.env.veredict'),
      `
datasource: sqlite
  path: ${dbPath.replace(/\\/g, '/')}
`,
      'utf-8'
    );

    const veredictPath = path.join(dir, 'p.veredict');
    await fs.writeFile(
      veredictPath,
      `
datasource: shop
  type: sqlite
  query: SELECT * FROM purchases;
  schema:
    id: number
    quantity: number

each.shop: RowCheck
  quantity LTE 10
`,
      'utf-8'
    );

    const run = await runveredictFile(veredictPath);
    expect(run.runs).toHaveLength(1);
    const result = run.runs[0]!.result;
    expect(result.kind).toBe('rows');
    if (result.kind === 'rows') {
      expect(result.rows.length).toBe(2);
      expect(result.rows[0]?.mainStepResults[0]).toBe(true);
    }

    await fs.rm(dir, { recursive: true, force: true });
  });

  it('runs analyses in file order and expands ${Prior} in a later datasource query', async () => {
    const dir = await fs.mkdtemp(path.join(tmpdir(), 'veredict-dsl-e2e-'));
    process.env['veredict_CONFIG_DIR'] = dir;

    const dbPath = path.join(dir, 't.db');
    const db = new Database(dbPath);
    try {
      db.exec(`
        CREATE TABLE purchases (id INTEGER PRIMARY KEY, quantity INTEGER);
        INSERT INTO purchases (id, quantity) VALUES (1, 1), (2, 5), (3, 20);
      `);
    } finally {
      db.close();
    }

    const dbPathPosix = dbPath.replace(/\\/g, '/');
    await fs.writeFile(
      path.join(dir, '.env.veredict'),
      `
datasource: sqlite
  path: ${dbPathPosix}
`,
      'utf-8'
    );

    const veredictPath = path.join(dir, 'chain.veredict');
    await fs.writeFile(
      veredictPath,
      `
datasource: shop
  type: sqlite
  query: SELECT * FROM purchases;
  schema:
    id: number
    quantity: number

each.shop: First
  quantity LTE 2

datasource: shop2
  type: sqlite
  query: SELECT * FROM purchases WHERE id IN (\${First});
  schema:
    id: number
    quantity: number

each.shop2: Second
  quantity LTE 10
`,
      'utf-8'
    );

    const run = await runveredictFile(veredictPath);
    expect(run.runs).toHaveLength(2);
    expect(run.runs[0]!.analysisName).toBe('First');
    expect(run.runs[1]!.analysisName).toBe('Second');
    const second = run.runs[1]!.result;
    expect(second.kind).toBe('rows');
    if (second.kind === 'rows') {
      expect(second.rows.map((r) => r.row['id'])).toEqual([1]);
    }

    await fs.rm(dir, { recursive: true, force: true });
  });

  it('expands ${Prior} in operator arguments of a later analysis', async () => {
    const dir = await fs.mkdtemp(path.join(tmpdir(), 'veredict-dsl-e2e-'));
    process.env['veredict_CONFIG_DIR'] = dir;

    const dbPath = path.join(dir, 't.db');
    const db = new Database(dbPath);
    try {
      db.exec(`
        CREATE TABLE purchases (id INTEGER PRIMARY KEY, cpf TEXT);
        INSERT INTO purchases (id, cpf) VALUES
          (1, '11111111111'),
          (2, '22222222222'),
          (3, '33333333333');
      `);
    } finally {
      db.close();
    }

    const dbPathPosix = dbPath.replace(/\\/g, '/');
    await fs.writeFile(
      path.join(dir, '.env.veredict'),
      `
datasource: sqlite
  path: ${dbPathPosix}
`,
      'utf-8'
    );

    const veredictPath = path.join(dir, 'chain-operator.veredict');
    await fs.writeFile(
      veredictPath,
      `
datasource: shop
  type: sqlite
  query: SELECT * FROM purchases;
  schema:
    id: number
    cpf: string

each.shop: Prior
  cpf IN "11111111111","33333333333"

each.shop: Current
  cpf IN \${Prior}

result:
  Prior:
    true: prior_ok
    false: prior_ko
    key: cpf
`,
      'utf-8'
    );

    const run = await runveredictFile(veredictPath);
    expect(run.runs).toHaveLength(2);
    const current = run.runs[1]!.result;
    expect(current.kind).toBe('rows');
    if (current.kind === 'rows') {
      const passedIds = current.rows
        .filter((r) => r.mainStepResults[0] === true)
        .map((r) => r.row['id']);
      expect(passedIds).toEqual([1, 3]);
    }

    await fs.rm(dir, { recursive: true, force: true });
  });

  it('returns all datasource rows when analysis has no operations', async () => {
    const dir = await fs.mkdtemp(path.join(tmpdir(), 'veredict-dsl-e2e-'));
    process.env['veredict_CONFIG_DIR'] = dir;

    const dbPath = path.join(dir, 't.db');
    const db = new Database(dbPath);
    try {
      db.exec(`
        CREATE TABLE purchases (id INTEGER PRIMARY KEY, quantity INTEGER);
        INSERT INTO purchases (id, quantity) VALUES (1, 1), (2, 5), (3, 20);
      `);
    } finally {
      db.close();
    }

    const dbPathPosix = dbPath.replace(/\\/g, '/');
    await fs.writeFile(
      path.join(dir, '.env.veredict'),
      `
datasource: sqlite
  path: ${dbPathPosix}
`,
      'utf-8'
    );

    const veredictPath = path.join(dir, 'empty-ops.veredict');
    await fs.writeFile(
      veredictPath,
      `
datasource: shop
  type: sqlite
  query: SELECT * FROM purchases;
  schema:
    id: number
    quantity: number

each.shop: EmptyOps
`,
      'utf-8'
    );

    const run = await runveredictFile(veredictPath);
    expect(run.runs).toHaveLength(1);
    const result = run.runs[0]!.result;
    expect(result.kind).toBe('rows');
    if (result.kind === 'rows') {
      const passedIds = result.rows
        .filter((r) => r.mainStepResults.every((s) => typeof s !== 'boolean' || s === true))
        .map((r) => r.row['id']);
      expect(passedIds).toEqual([1, 2, 3]);
      expect(result.rows.every((r) => r.mainStepResults.length === 0)).toBe(true);
    }

    await fs.rm(dir, { recursive: true, force: true });
  });
});
