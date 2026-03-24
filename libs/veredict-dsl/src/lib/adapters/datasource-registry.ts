import Database from 'better-sqlite3';

import type { DatasourceConfig, SchemaColumnType } from '../config-types';
import type { DslDataSource } from '../executor/dsl-result';
import { buildZodSchema } from './build-zod-schema';
import { CsvDslDataSource } from './csv-dsl-datasource';
import { JsonArrayDslDataSource } from './json-dsl-datasource';
import { PostgresDslDataSource } from './postgres-dsl-datasource';
import { RestDslDataSource } from './rest-dsl-datasource';
import { SqliteDslDataSource } from './sqlite-dsl.datasource';

export interface DataSourceBuildOverride {
  readonly query?: string;
  readonly schema?: Readonly<Record<string, SchemaColumnType>>;
}

export interface DataSourceFactory {
  readonly type: DatasourceConfig['type'];
  build(config: DatasourceConfig, override?: DataSourceBuildOverride): DslDataSource;
}

const factories = new Map<DatasourceConfig['type'], DataSourceFactory>();

export function registerDataSourceFactory(factory: DataSourceFactory): void {
  factories.set(factory.type, factory);
}

export function getDataSourceFactory(type: DatasourceConfig['type']): DataSourceFactory | undefined {
  return factories.get(type);
}

export function buildDataSource(
  config: DatasourceConfig,
  override?: DataSourceBuildOverride
): DslDataSource {
  ensureDefaultDataSourcesRegistered();
  const f = factories.get(config.type);
  if (!f) {
    throw new Error(`No DataSourceFactory registered for type "${config.type}"`);
  }
  return f.build(config, override);
}

let defaultsRegistered = false;

export function ensureDefaultDataSourcesRegistered(): void {
  if (defaultsRegistered) return;
  defaultsRegistered = true;
  registerDataSourceFactory({
    type: 'sqlite',
    build(cfg, o) {
      if (!cfg.path) throw new Error('sqlite config requires path');
      const sql = o?.query ?? cfg.query;
      if (!sql || !sql.trim()) {
        throw new Error('sqlite datasource requires query in env or veredict file');
      }
      const zod = buildZodSchema(o?.schema);
      const db = new Database(cfg.path);
      return new SqliteDslDataSource(db, sql, zod);
    },
  });
  registerDataSourceFactory({
    type: 'csv',
    build(cfg) {
      if (!cfg.path) throw new Error('csv config requires path');
      return new CsvDslDataSource(cfg.path);
    },
  });
  registerDataSourceFactory({
    type: 'json',
    build(cfg) {
      if (!cfg.path) throw new Error('json config requires path');
      return new JsonArrayDslDataSource(cfg.path);
    },
  });
  registerDataSourceFactory({
    type: 'rest',
    build(cfg, o) {
      if (!cfg.url) throw new Error('rest config requires url');
      return new RestDslDataSource(cfg.url, buildZodSchema(o?.schema), cfg.headers);
    },
  });
  registerDataSourceFactory({
    type: 'postgres',
    build(cfg, o) {
      if (!cfg.host || !cfg.user || !cfg.password || !cfg.database || !cfg.port) {
        throw new Error(
          'postgres config requires host, port, user, password and database'
        );
      }
      const sql = o?.query ?? cfg.query;
      if (!sql || !sql.trim()) {
        throw new Error('postgres datasource requires query in veredict file');
      }
      const port = Number(cfg.port);
      if (!Number.isInteger(port) || port <= 0) {
        throw new Error(`postgres config port must be a positive integer, got "${cfg.port}"`);
      }
      const zod = buildZodSchema(o?.schema);
      return new PostgresDslDataSource(
        cfg.host,
        port,
        cfg.user,
        cfg.password,
        cfg.database,
        sql,
        zod
      );
    },
  });
}
