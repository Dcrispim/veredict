import Database from 'better-sqlite3';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import type { DatasetSchemaLike } from './sqlite-dynamic';
import {
  buildCreateTableSql,
  buildStubReferencedTableSql,
  collectReferencedForeignKeyTargets,
  createTableFromSchema,
  insertRows,
  readAllRows,
} from './sqlite-dynamic';

describe('sqlite-dynamic', () => {
  const schema: DatasetSchemaLike = {
    table: 't1',
    fields: {
      name: { type: 'string' },
      n: { type: 'number' },
    },
  };

  it('buildCreateTableSql includes _id and columns', () => {
    const sql = buildCreateTableSql(schema);
    expect(sql).toContain('_id');
    expect(sql).toContain('"name"');
  });

  it('collectReferencedForeignKeyTargets and stub SQL', () => {
    const s: DatasetSchemaLike = {
      table: 'purchases',
      fields: {
        user_id: { type: 'integer', foreignKey: 'users.id' },
        product_id: { type: 'integer', foreignKey: 'products.id' },
      },
    };
    const refs = collectReferencedForeignKeyTargets(s);
    expect(refs.get('users')?.has('id')).toBe(true);
    expect(refs.get('products')?.has('id')).toBe(true);
    expect(buildStubReferencedTableSql('users', ['id'])).toContain(
      'CREATE TABLE IF NOT EXISTS "users"'
    );
  });

  it('inserts and reads rows', () => {
    const dir = mkdtempSync(join(tmpdir(), 'veredict-io-'));
    const path = join(dir, 'x.db');
    const db = new Database(path);
    try {
      createTableFromSchema(db, schema);
      insertRows(db, schema, [
        { name: 'a', n: 1 },
        { name: 'b', n: 2 },
      ]);
      const rows = readAllRows(db, 't1');
      expect(rows).toHaveLength(2);
      expect(rows[0]['name']).toBe('a');
    } finally {
      db.close();
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
