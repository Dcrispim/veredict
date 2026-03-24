import * as fs from 'node:fs/promises';
import * as path from 'node:path';

import type { DatasourceConfig, DatasourceType } from '../config-types';
import { parseEnvFile } from './parse-env-file';
import { substituteEnvVars } from './substitute-env-vars';

/**
 * Diretório base: `veredict_CONFIG_DIR` ou `process.cwd()`.
 */
export function getveredictConfigDir(): string {
  return process.env['veredict_CONFIG_DIR'] ?? process.cwd();
}

export interface LoadEnvironmentOptions {
  /** Diretório onde procurar `.env.veredict` (predefinição: {@link getveredictConfigDir}). */
  readonly baseDir?: string;
}

/**
 * Carrega `.env.veredict` ou `.env.<envName>.veredict`, faz parse e substitui `${VAR}`.
 */
export async function loadEnvironment(
  envName?: string,
  options?: LoadEnvironmentOptions
): Promise<Map<DatasourceType, DatasourceConfig>> {
  const baseDir = options?.baseDir ?? getveredictConfigDir();
  const fileName = envName ? `.env.${envName}.veredict` : '.env.veredict';
  const filePath = path.join(baseDir, fileName);
  const content = await fs.readFile(filePath, 'utf-8');
  const configs = parseEnvFile(content);
  return substituteEnvVars(configs);
}
