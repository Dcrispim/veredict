import Database from 'better-sqlite3';
import {
  createReferencedTablesIfMissing,
  createTableFromSchema,
  DatasetSchemaLike,
  insertRows,
} from '@veredict/io';
import type { DatasetSchema } from '@veredict/utils';
import { generateRows } from './row-generator';

export interface WriteDatasetOptions {
  /** Cria tabelas referenciadas por `foreignKey` (stub) antes da tabela principal; durante o insert desliga `foreign_keys` para valores sintéticos. */
  createTables?: boolean;
}

export async function writeDatasetsToSqlite(
  dbPath: string,
  schemas: DatasetSchema[],
  rowCount: number,
  options?: WriteDatasetOptions
): Promise<void> {
  if (schemas.length === 0) {
    throw new Error('At least one schema is required');
  }
  const createTables = options?.createTables ?? false;
  const db = new Database(dbPath);
  try {
    db.pragma('journal_mode = WAL');
    for (const schema of schemas) {
      if (createTables) {
        createReferencedTablesIfMissing(db, schema as DatasetSchemaLike);
      }
      createTableFromSchema(db, schema as DatasetSchemaLike);
    }
    if (createTables) {
      db.pragma('foreign_keys = OFF');
    }
    for (const schema of schemas) {
      const rows = await generateRows(schema, rowCount);
      insertRows(db, schema as DatasetSchemaLike, rows);
    }
  } finally {
    db.close();
  }
}

export async function writeDatasetToSqlite(
  schema: DatasetSchema,
  dbPath: string,
  rowCount: number,
  options?: WriteDatasetOptions
): Promise<void> {
  return writeDatasetsToSqlite(dbPath, [schema], rowCount, options);
}
