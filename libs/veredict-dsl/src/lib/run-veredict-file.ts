import * as fs from 'node:fs/promises';
import * as path from 'node:path';

import { buildDataSource } from './adapters/datasource-registry';
import { expandAnalysisOperatorPlaceholders } from './analysis-operator-placeholder-expand';
import type { DatasourceConfig, DatasourceType, VeredictDocument } from './config-types';
import { SqliteDslDataSource } from './adapters/sqlite-dsl.datasource';
import { DslExecutor } from './executor/dsl-executor';
import type { DslExecutionResult } from './executor/dsl-result';
import { loadEnvironment } from './environment/load-environment';
import { parseveredictFile } from './parser/veredict-file-parser';
import { collectOutcomeKeys, labelsForAnalysis } from './outcome-keys';
import { expandQueryPlaceholders, type OutcomeKeyStore } from './query-placeholder-expand';

export interface RunveredictFileOptions {
  /** Diretório do cluster (`.env.veredict`); sobrepõe `veredict_CONFIG_DIR` / cwd para esta execução. */
  readonly configDir?: string;
  /** Quando true, imprime as queries SQL já expandidas (com placeholders resolvidos). */
  readonly showSql?: boolean;
}

export interface VeredictAnalysisRun {
  readonly analysisName: string;
  readonly connectionProfile: string;
  readonly result: DslExecutionResult;
}

export interface VeredictRunResult {
  readonly document: VeredictDocument;
  readonly runs: readonly VeredictAnalysisRun[];
}

/**
 * Carrega ambiente, parse do `.veredict`, executa análises por ordem global no ficheiro (`fileOrder`),
 * substituindo `${Analise}` nas queries dos datasources com chaves das análises anteriores.
 */
export async function runveredictFile(
  veredictPath: string,
  envName?: string,
  options?: RunveredictFileOptions
): Promise<VeredictRunResult> {
  let envMap = new Map<DatasourceType, DatasourceConfig>();
  try {
    envMap = await loadEnvironment(envName, {
      ...(options?.configDir !== undefined ? { baseDir: options.configDir } : {}),
    });
  } catch (e) {
    const err = e as NodeJS.ErrnoException;
    if (err.code !== 'ENOENT') {
      throw e;
    }
  }
  const absolute = path.isAbsolute(veredictPath)
    ? veredictPath
    : path.join(process.cwd(), veredictPath);
  const content = await fs.readFile(absolute, 'utf-8');
  const document = parseveredictFile(content);
  const executor = new DslExecutor();
  const runs: VeredictAnalysisRun[] = [];
  const outcomeStore = new Map<string, { trueKeys: string[]; falseKeys: string[] }>();

  const sortedAnalyses = [...document.analyses].sort((a, b) => a.fileOrder - b.fileOrder);

  for (const entry of sortedAnalyses) {
    const spec = document.datasources[entry.connectionProfile];
    if (!spec) {
      throw new Error(`Internal error: missing datasource spec for "${entry.connectionProfile}"`);
    }
    const envCfg = envMap.get(spec.type);
    if (!envCfg) {
      throw new Error(
        `No environment block for datasource type "${spec.type}". Add a "datasource: ${spec.type}" section in .env.veredict`
      );
    }
    if (envCfg.type !== spec.type) {
      throw new Error(`Internal: env config type "${envCfg.type}" !== spec.type "${spec.type}"`);
    }

    const storeView: OutcomeKeyStore = outcomeStore;
    
    const baseQuery = spec.query ?? '';
    const expandedQuery = expandQueryPlaceholders(baseQuery, storeView, spec.schema ?? {}, entry.name);
    if (options?.showSql === true) {
      console.log(
        `[show-sql] analysis="${entry.name}" datasource="${entry.connectionProfile}"\n${expandedQuery}`
      );
    }

    const mergedConfig: DatasourceConfig = {
      ...(envCfg ?? {}),
      type: spec.type,
      ...(spec.path !== undefined ? { path: spec.path } : {}),
      ...(spec.url !== undefined ? { url: spec.url } : {}),
      ...(spec.method !== undefined ? { method: spec.method } : {}),
      ...(spec.headers !== undefined ? { headers: spec.headers } : {}),
      ...(expandedQuery.length > 0 ? { query: expandedQuery } : {}),
    };

    if (spec.type === 'sqlite' || spec.type === 'csv' || spec.type === 'json') {
      const p = mergedConfig.path?.trim();
      if (!p) {
        throw new Error(
          `Datasource "${entry.connectionProfile}" (${spec.type}) requires path: in the .veredict block or in .env.veredict under datasource: ${spec.type}`
        );
      }
    }
    if (spec.type === 'rest' && !mergedConfig.url?.trim()) {
      throw new Error(
        `Datasource "${entry.connectionProfile}" (rest) requires url: in the .veredict block or in .env.veredict`
      );
    }

    const dataSource = buildDataSource(mergedConfig, {
      query: expandedQuery,
      ...(spec.schema !== undefined ? { schema: spec.schema } : {}),
    });

    try {
      const expandedProgram = expandAnalysisOperatorPlaceholders(entry.program, outcomeStore);
      const result = await executor.execute(expandedProgram, dataSource);
      runs.push({
        analysisName: entry.name,
        connectionProfile: entry.connectionProfile,
        result,
      });
      const labels = labelsForAnalysis(entry.name, document.outcomeMappings);
      const keyColumn = document.outcomeMappings[entry.name]?.keyColumn;
      const { trueKeys, falseKeys } = collectOutcomeKeys(result, labels, keyColumn);
      outcomeStore.set(entry.name, { trueKeys, falseKeys });
    } finally {
      if (dataSource instanceof SqliteDslDataSource) {
        dataSource.close();
      }
    }
  }

  return { document, runs };
}
