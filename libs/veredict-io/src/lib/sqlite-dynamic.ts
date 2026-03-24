import type { Database } from 'better-sqlite3';

/** Mirrors veredict-utils FieldSchema for SQLite DDL without cross-lib imports at compile time. */
export type FieldSchemaLike =
  | { type: 'string'; unique?: boolean }
  | { type: 'number'; min?: number; max?: number; unique?: boolean }
  | {
      type: 'integer';
      min?: number;
      max?: number;
      unique?: boolean;
      primaryKey?: boolean;
      autoIncrement?: boolean;
      foreignKey?: string;
    }
  | { type: 'decimal'; min?: number; max?: number; unique?: boolean }
  | { type: 'boolean'; unique?: boolean }
  | { type: 'date'; unique?: boolean }
  | { type: 'datetime'; unique?: boolean }
  | { type: 'enum'; enumValues: string[]; unique?: boolean }
  | { type: 'string_list'; listValues: string[]; unique?: boolean }
  | { type: 'uuid'; unique?: boolean }
  | { type: 'cpf'; unique?: boolean; invalidRate?: number }
  | { type: 'json'; body: Record<string, FieldSchemaLike>; unique?: boolean };

export interface DatasetSchemaLike {
  table: string;
  fields: Record<string, FieldSchemaLike>;
}

export function parseForeignKey(ref: string): { table: string; column: string } | null {
  const m = /^([a-zA-Z_][a-zA-Z0-9_]*)\.([a-zA-Z_][a-zA-Z0-9_]*)$/.exec(ref);
  if (!m) {
    return null;
  }
  return { table: m[1], column: m[2] };
}

/** Tabelas e colunas referenciadas por `foreignKey` (exclui auto-referência à tabela do schema). */
export function collectReferencedForeignKeyTargets(
  schema: DatasetSchemaLike
): Map<string, Set<string>> {
  const map = new Map<string, Set<string>>();
  for (const field of Object.values(schema.fields)) {
    if (field.type !== 'integer' || !field.foreignKey) {
      continue;
    }
    const p = parseForeignKey(field.foreignKey);
    if (!p) {
      continue;
    }
    if (p.table === schema.table) {
      continue;
    }
    let cols = map.get(p.table);
    if (!cols) {
      cols = new Set<string>();
      map.set(p.table, cols);
    }
    cols.add(p.column);
  }
  return map;
}

/** DDL mínimo para satisfazer REFERENCES (uma coluna: PK; várias: PK na primeira). */
export function buildStubReferencedTableSql(
  tableName: string,
  columnNames: string[]
): string {
  const unique = [...new Set(columnNames)].sort();
  if (unique.length === 0) {
    throw new Error('Stub table requires at least one column');
  }
  const qt = quoteIdent(tableName);
  if (unique.length === 1) {
    const c = quoteIdent(unique[0]);
    return `CREATE TABLE IF NOT EXISTS ${qt} (${c} INTEGER PRIMARY KEY NOT NULL)`;
  }
  const first = quoteIdent(unique[0]);
  const rest = unique
    .slice(1)
    .map((n) => `${quoteIdent(n)} INTEGER NOT NULL`)
    .join(', ');
  return `CREATE TABLE IF NOT EXISTS ${qt} (${first} INTEGER PRIMARY KEY NOT NULL, ${rest})`;
}

/** Cria tabelas referenciadas por FKs do schema (IF NOT EXISTS), antes da tabela principal. */
export function createReferencedTablesIfMissing(
  db: Database,
  schema: DatasetSchemaLike
): void {
  const refs = collectReferencedForeignKeyTargets(schema);
  const tableNames = [...refs.keys()].sort();
  for (const t of tableNames) {
    const cols = refs.get(t);
    if (!cols || cols.size === 0) {
      continue;
    }
    db.exec(buildStubReferencedTableSql(t, [...cols]));
  }
}

/** SQLite stores dates as ISO 8601 text. Booleans as INTEGER 0/1. */
export function sqlTypeForField(field: FieldSchemaLike): 'TEXT' | 'INTEGER' | 'REAL' {
  switch (field.type) {
    case 'string':
    case 'date':
    case 'datetime':
    case 'enum':
    case 'string_list':
    case 'uuid':
    case 'cpf':
    case 'json':
      return 'TEXT';
    case 'boolean':
      return 'INTEGER';
    case 'integer':
      return 'INTEGER';
    case 'decimal':
    case 'number':
      return 'REAL';
    default: {
      const _exhaustive: never = field;
      return _exhaustive;
    }
  }
}

function quoteIdent(name: string): string {
  if (!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(name)) {
    throw new Error(`Invalid SQL identifier: ${name}`);
  }
  return `"${name.replace(/"/g, '""')}"`;
}

function hasAutoIncrementPrimaryKey(schema: DatasetSchemaLike): boolean {
  for (const field of Object.values(schema.fields)) {
    if (
      field.type === 'integer' &&
      field.primaryKey &&
      field.autoIncrement
    ) {
      return true;
    }
  }
  return false;
}

function columnSql(name: string, field: FieldSchemaLike): string {
  const col = quoteIdent(name);
  if (field.type === 'integer' && field.primaryKey && field.autoIncrement) {
    return `${col} INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL`;
  }
  if (field.type === 'integer' && field.primaryKey && !field.autoIncrement) {
    return `${col} INTEGER PRIMARY KEY NOT NULL`;
  }
  const ty = sqlTypeForField(field);
  let line = `${col} ${ty} NOT NULL`;
  if (field.unique) {
    line += ' UNIQUE';
  }
  if (
    field.type === 'integer' &&
    field.foreignKey &&
    !(field.primaryKey && field.autoIncrement)
  ) {
    const parsed = parseForeignKey(field.foreignKey);
    if (parsed) {
      line += ` REFERENCES ${quoteIdent(parsed.table)}(${quoteIdent(parsed.column)})`;
    }
  }
  return line;
}

export function buildCreateTableSql(schema: DatasetSchemaLike): string {
  const table = quoteIdent(schema.table);
  const lines: string[] = [];
  if (!hasAutoIncrementPrimaryKey(schema)) {
    lines.push('"_id" INTEGER PRIMARY KEY AUTOINCREMENT');
  }
  for (const [name, field] of Object.entries(schema.fields)) {
    lines.push(columnSql(name, field));
  }
  return `CREATE TABLE IF NOT EXISTS ${table} (${lines.join(', ')})`;
}

export function createTableFromSchema(db: Database, schema: DatasetSchemaLike): void {
  db.exec(buildCreateTableSql(schema));
}

/** Columns to persist (excludes SQLite autoincrement PK filled by the engine). */
export function dataColumnNames(schema: DatasetSchemaLike): string[] {
  return Object.entries(schema.fields)
    .filter(([_, f]) => {
      if (
        f.type === 'integer' &&
        f.primaryKey &&
        f.autoIncrement
      ) {
        return false;
      }
      return true;
    })
    .map(([name]) => name);
}

function normalizeCell(field: FieldSchemaLike, value: unknown): unknown {
  switch (field.type) {
    case 'boolean':
      return value === true || value === 1 ? 1 : 0;
    case 'integer': {
      const n = Number(value);
      return Number.isFinite(n) ? Math.trunc(n) : toSqlitePrimitive(value);
    }
    case 'number':
    case 'decimal': {
      const n = Number(value);
      return Number.isFinite(n) ? n : toSqlitePrimitive(value);
    }
    case 'date':
    case 'datetime':
      if (value instanceof Date) {
        return value.toISOString();
      }
      return toSqlitePrimitive(value);
    case 'json':
      if (value !== null && typeof value === 'object' && !Buffer.isBuffer(value)) {
        return JSON.stringify(value);
      }
      return toSqlitePrimitive(value);
    case 'string':
    case 'enum':
    case 'string_list':
    case 'uuid':
    case 'cpf':
      return toSqlitePrimitive(value);
    default:
      return toSqlitePrimitive(value);
  }
}

function toSqlitePrimitive(value: unknown): string | number | bigint | Buffer | null {
  if (value === undefined || value === null) {
    return null;
  }
  if (
    typeof value === 'string' ||
    typeof value === 'number' ||
    typeof value === 'bigint'
  ) {
    return value;
  }
  if (typeof value === 'boolean') {
    return value ? 1 : 0;
  }
  if (Buffer.isBuffer(value)) {
    return value;
  }
  if (value instanceof Date) {
    return value.toISOString();
  }
  if (typeof value === 'object') {
    return JSON.stringify(value);
  }
  return String(value);
}

export function normalizeRowForSqlite(
  schema: DatasetSchemaLike,
  row: Record<string, unknown>
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const name of dataColumnNames(schema)) {
    const field = schema.fields[name];
    if (!field) {
      continue;
    }
    out[name] = normalizeCell(field, row[name]);
  }
  return out;
}

export function insertRows(
  db: Database,
  schema: DatasetSchemaLike,
  rows: Record<string, unknown>[]
): void {
  if (rows.length === 0) {
    return;
  }
  const cols = dataColumnNames(schema);
  if (cols.length === 0) {
    return;
  }
  const normalized = rows.map((r) => normalizeRowForSqlite(schema, r));
  const table = quoteIdent(schema.table);
  const colSql = cols.map(quoteIdent).join(', ');
  const placeholders = cols.map(() => '?').join(', ');
  const stmt = db.prepare(
    `INSERT INTO ${table} (${colSql}) VALUES (${placeholders})`
  );
  const run = db.transaction((batch: Record<string, unknown>[]) => {
    for (const row of batch) {
      const values = cols.map((c) => row[c]);
      stmt.run(...values);
    }
  });
  run(normalized);
}

export function readAllRows(db: Database, tableName: string): Record<string, unknown>[] {
  const table = quoteIdent(tableName);
  const stmt = db.prepare(`SELECT * FROM ${table}`);
  return stmt.all() as Record<string, unknown>[];
}
