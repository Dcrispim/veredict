import Database from 'better-sqlite3';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { z } from 'zod';
import { createTableFromSchema, insertRows, readAllRows } from '@veredict/io';
import type { DatasetSchema } from '@veredict/utils';
import { AutomatedCpfReviewAnalysis } from './analysis/automated-analysis';
import { SqliteDataSource } from './datasource/sqlite-datasource';
import { DataSourceFilter } from './filter/datasource-filter';
import { parseFilterDefinition } from './filter-parse';
import { AnalysisSet, createAnalysis } from '@veredict/core';
import type { Decision } from '@veredict/core';

const cpfRowSchema = z.object({
  _id: z.coerce.number(),
  cpf: z.string(),
  nome: z.string(),
  idade: z.coerce.number(),
  pendencia: z.coerce.number(),
  status: z.string(),
});

describe('integration pipeline', () => {
  it('generates sqlite, runs analysis, filters', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'veredict-int-'));
    const dbPath = join(dir, 't.db');
    const schema: DatasetSchema = {
      table: 'cpf_data',
      fields: {
        cpf: { type: 'string', unique: true, mask: 'cpf_mask' },
        nome: { type: 'string' },
        idade: { type: 'number', min: 18, max: 90 },
        pendencia: { type: 'boolean' },
        status: {
          type: 'enum',
          enumValues: ['APPROVED', 'REJECTED', 'PENDING'],
        },
      },
    };

    const db = new Database(dbPath);
    try {
      createTableFromSchema(db, schema);
      insertRows(db, schema, [
        {
          cpf: '12345678909',
          nome: 'a',
          idade: 20,
          pendencia: false,
          status: 'APPROVED',
        },
        {
          cpf: '12',
          nome: 'b',
          idade: 30,
          pendencia: false,
          status: 'PENDING',
        },
      ]);
    } finally {
      db.close();
    }

    const dbRead = new Database(dbPath);
    try {
      const sqliteDs = new SqliteDataSource(
        dbRead,
        'SELECT * FROM cpf_data',
        cpfRowSchema
      );
      const data = await sqliteDs.resolve();
      expect(data.length).toBe(2);

      const cpfAnalysis = await new AutomatedCpfReviewAnalysis().run(data);
      const set = new AnalysisSet();
      set.set('cpf_review', cpfAnalysis);

      const fraudMap = new Map<string, Decision>();
      for (const row of data) {
        fraudMap.set(String(row['_id']), { outcome: 'LOW' });
      }
      set.set('fraud_score', createAnalysis(fraudMap));

      const filterDef = parseFilterDefinition({
        conditions: [
          { analysis: 'cpf_review', operator: 'EQUALS', value: 'APPROVED' },
          { analysis: 'fraud_score', operator: 'IN', value: ['LOW', 'MEDIUM'] },
        ],
        logic: 'AND',
      });

      const filtered = new DataSourceFilter(
        sqliteDs,
        set,
        filterDef,
        (r) => String(r['_id'])
      );
      const out = await filtered.resolve();
      expect(out.length).toBe(1);
      expect(String(out[0]['cpf'])).toContain('12345678909');
    } finally {
      dbRead.close();
    }

    const db2 = new Database(dbPath);
    try {
      const all = readAllRows(db2, 'cpf_data');
      expect(all.length).toBe(2);
    } finally {
      db2.close();
    }

    rmSync(dir, { recursive: true, force: true });
  });
});
