import * as fs from 'node:fs/promises';
import { homedir } from 'node:os';
import * as path from 'node:path';

const CLUSTER_DIR = path.join(homedir(), '.veredict');
export const CLUSTER_STORE_PATH = path.join(CLUSTER_DIR, 'cluster');

/**
 * Resolve um path de cluster: diretório usa-se tal como está; ficheiro usa-se o diretório pai.
 */
export async function resolveClusterConfigDir(clusterPath: string): Promise<string> {
  const abs = path.resolve(clusterPath);
  const st = await fs.stat(abs);
  if (st.isDirectory()) return abs;
  if (st.isFile()) return path.dirname(abs);
  throw new Error(`Cluster path is not a file or directory: ${abs}`);
}

export async function readPersistedClusterDir(): Promise<string | undefined> {
  try {
    const raw = (await fs.readFile(CLUSTER_STORE_PATH, 'utf-8')).trim();
    if (!raw) return undefined;
    return path.resolve(raw);
  } catch (e) {
    const err = e as NodeJS.ErrnoException;
    if (err.code === 'ENOENT') return undefined;
    throw e;
  }
}

export async function writePersistedClusterDir(dir: string): Promise<void> {
  await fs.mkdir(CLUSTER_DIR, { recursive: true });
  await fs.writeFile(CLUSTER_STORE_PATH, `${path.resolve(dir)}\n`, 'utf-8');
}

/**
 * Ordem: `--use-cluster` (só esta execução) → `veredict_CONFIG_DIR` → ficheiro `~/.veredict/cluster` → cwd.
 */
export async function resolveConfigDirForRun(useCluster: string | undefined): Promise<string> {
  if (useCluster !== undefined) {
    return resolveClusterConfigDir(useCluster);
  }
  const fromEnv = process.env['veredict_CONFIG_DIR'];
  if (fromEnv !== undefined && fromEnv.length > 0) {
    return path.resolve(fromEnv);
  }
  const persisted = await readPersistedClusterDir();
  if (persisted !== undefined) {
    return persisted;
  }
  return process.cwd();
}
