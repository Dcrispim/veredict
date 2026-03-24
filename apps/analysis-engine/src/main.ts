import { parseArgs } from 'node:util';
import * as path from 'node:path';
import { runveredictFile } from '@veredict/dsl';
import { veredictRunToFlatExport } from './analysis/veredict-export';
import { writeJsonFile } from '@veredict/io';
import {
  CLUSTER_STORE_PATH,
  resolveClusterConfigDir,
  resolveConfigDirForRun,
  writePersistedClusterDir,
} from './cluster-config';
import { runPurchaseAnalysis } from './analysis/purchase_analysis';
function printHelp(): void {
  console.log(`analysis-engine

Usage:
  analysis-engine --set-cluster <path>
      Grava o diretório de ambiente (cluster) atual. <path> pode ser uma pasta com .env.veredict
      ou o próprio ficheiro; o caminho absoluto é guardado em ${CLUSTER_STORE_PATH}

  analysis-engine --veredict <path> [--use-cluster <path>] [--export <jsonPath>]
      Executa o ficheiro .veredict. O ambiente vem de: --use-cluster (só esta execução), senão
      veredict_CONFIG_DIR, senão o cluster gravado com --set-cluster, senão cwd.

  --key <string>
      Retorna apenas a key de topo especificada no JSON de saída.

  --keys <string> (pode repetir)
      Retorna apenas as keys de topo especificadas no JSON de saída.

  --show-sql
      Mostra no console as queries SQL parseadas e com referências aplicadas.

  --colapse <number> (default: 3)
      Em listas, mostra os N primeiros e N últimos itens e insere
      "[...<itens restantes>]" no meio quando o tamanho for >= 2N + (N - 1).

  analysis-engine [--db <path>] [--export <jsonPath>]
      POC compras (sem --veredict): análise purchase sobre SQLite.

  --help    Esta ajuda
`);
}

function buildOutcomePayload(
  analysis: import('@veredict/core').Analysis
): {
  [outcome: string]: string[];
} & { causes: Record<string, string[]> } {
  const out = {
    causes: {} as Record<string, string[]>,
  } as { [outcome: string]: string[] } & { causes: Record<string, string[]> };

  for (const [k, v] of analysis.results.entries()) {
    const outcome = v.outcome;
    if (!out[outcome]) {
      out[outcome] = [];
    }
    out[outcome].push(k);
    if (v.reason) {
      if (!out.causes[v.reason]) {
        out.causes[v.reason] = [];
      }
      out.causes[v.reason].push(k);
    }
  }
  return out;
}

function pickOutputKeys(
  out: Record<string, unknown>,
  key: string | undefined,
  keys: string[] | undefined
): Record<string, unknown> {
  const requested = new Set<string>();
  if (key !== undefined) requested.add(key);
  for (const k of keys ?? []) requested.add(k);
  if (requested.size === 0) return out;

  const filtered: Record<string, unknown> = {};
  for (const k of requested) {
    if (Object.prototype.hasOwnProperty.call(out, k)) {
      filtered[k] = out[k];
    }
  }
  return filtered;
}

function collapseArray<T>(items: T[], n: number): Array<T | string> {
  const threshold = 2 * n + (n - 1);
  if (items.length < threshold) return items;
  const hiddenCount = items.length - 2 * n;
  const start = items.slice(0, n);
  const end = items.slice(items.length - n);
  return [...start, `[...${hiddenCount} itens restantes]`, ...end];
}

function collapseLists(value: unknown, n: number): unknown {
  if (Array.isArray(value)) {
    return collapseArray(value, n);
  }
  if (value !== null && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) {
      out[k] = collapseLists(v, n);
    }
    return out;
  }
  return value;
}

async function main(): Promise<void> {
  const raw = process.argv.slice(2);
  if (raw[0] === 'help' || raw[0] === '--help') {
    printHelp();
    process.exit(0);
  }

  const { values } = parseArgs({
    args: raw,
    options: {
      'set-cluster': { type: 'string' },
      'use-cluster': { type: 'string' },
      veredict: { type: 'string' },
      export: { type: 'string' },
      db: { type: 'string', default: 'out.db' },
      key: { type: 'string' },
      keys: { type: 'string', multiple: true },
      'show-sql': { type: 'boolean', default: false },
      colapse: { type: 'string', default: '3' },
    },
    allowPositionals: false,
  });

  const setCluster = values['set-cluster'];
  const useCluster = values['use-cluster'];
  const veredictPath = values['veredict'];

  if (setCluster !== undefined) {
    const dir = await resolveClusterConfigDir(setCluster);
    await writePersistedClusterDir(dir);
    console.log(`Cluster guardado: ${dir}`);
    console.log(`Ficheiro: ${CLUSTER_STORE_PATH}`);
    process.exit(0);
  }

  if (veredictPath !== undefined) {
    const configDir = await resolveConfigDirForRun(useCluster);
    const veredictAbs = path.isAbsolute(veredictPath)
      ? veredictPath
      : path.join(process.cwd(), veredictPath);

    const runResult = await runveredictFile(veredictAbs, undefined, {
      configDir,
      showSql: values['show-sql'],
    });
    const out = collapseLists(
      pickOutputKeys(veredictRunToFlatExport(runResult), values.key, values.keys),
      Math.max(1, Number.parseInt(values.colapse ?? '3', 10) || 3)
    ) as Record<string, unknown>;
    const decisionCount = runResult.runs.reduce((n, r) => {
      if (r.result.kind === 'rows') return n + r.result.rows.length;
      return n + 1;
    }, 0);

    if (values.export) {
      writeJsonFile(values.export, out);
      console.log(`Wrote ${decisionCount} row outcomes across ${runResult.runs.length} analyses to ${values.export}`);
    } else {
      console.log(JSON.stringify(out, null, 2));
    }
    return;
  }

  if (useCluster !== undefined) {
    console.error(
      'Aviso: --use-cluster sem --veredict é ignorado (use --veredict para carregar um .veredict).'
    );
  }

  const dbPath = values.db ?? 'out.db';
  const analysis = await runPurchaseAnalysis(dbPath);
  const out = collapseLists(
    pickOutputKeys(buildOutcomePayload(analysis), values.key, values.keys),
    Math.max(1, Number.parseInt(values.colapse ?? '3', 10) || 3)
  ) as Record<string, unknown>;

  if (values.export) {
    writeJsonFile(values.export, out);
    console.log(`Wrote ${analysis.results.size} purchase decisions to ${values.export}`);
  } else {
    console.log(JSON.stringify(out, null, 2));
  }
}

main().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
