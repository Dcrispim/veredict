import { parseArgs } from 'node:util';
import { loadDatasetSchemasFromPath } from './schema-loader';
import { writeDatasetsToSqlite } from './sqlite-writer';

function printHelp(): void {
  console.log(`Usage:
  dataset-generator generate --schema <path> --db <path> [--rows N] [--seed N] [--create-tables]

  --create-tables  Cria tabelas referenciadas por foreignKey (stub) antes da tabela principal.
`);
}

async function main(): Promise<void> {
  const raw = process.argv.slice(2);
  if (raw[0] === 'help' || raw[0] === '--help') {
    printHelp();
    process.exit(0);
  }
  if (raw[0] === 'generate') {
    raw.shift();
  }

  const { values } = parseArgs({
    args: raw,
    options: {
      schema: { type: 'string' },
      db: { type: 'string' },
      output: { type: 'string' },
      rows: { type: 'string', default: '100' },
      seed: { type: 'string' },
      'create-tables': { type: 'boolean', default: false },
    },
    allowPositionals: false,
  });

  const schemaPath = values.schema;
  const dbPath = values.db ?? values.output;
  if (!schemaPath || !dbPath) {
    console.error('Missing --schema or --db (or --output)');
    printHelp();
    process.exit(1);
  }

  const rows = Number.parseInt(values.rows ?? '100', 10);
  if (!Number.isFinite(rows) || rows < 0) {
    console.error('Invalid --rows');
    process.exit(1);
  }

  const seedParsed =
    values.seed !== undefined ? Number.parseInt(values.seed, 10) : undefined;
  if (values.seed !== undefined && !Number.isFinite(seedParsed)) {
    console.error('Invalid --seed');
    process.exit(1);
  }

  if (seedParsed !== undefined) {
    const { faker } = await import('@faker-js/faker');
    faker.seed(seedParsed);
  }

  const schemas = loadDatasetSchemasFromPath(schemaPath);
  await writeDatasetsToSqlite(dbPath, schemas, rows, {
    createTables: values['create-tables'] === true,
  });
  const tableNames = schemas.map((s) => s.table).join(', ');
  console.log(
    `Wrote ${rows} rows per table to ${dbPath} (${schemas.length} table(s): ${tableNames})`
  );
}

main().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
