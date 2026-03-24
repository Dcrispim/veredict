import { keyof } from 'zod';
import { parsePlaceholderInner } from './analysis-query-placeholders';


export type OutcomeKeyStore = ReadonlyMap<
  string,
  { readonly trueKeys: readonly string[]; readonly falseKeys: readonly string[] }
>;

/** Lista SQL para usar dentro de `IN (${...})` ou `NOT IN (${...})`. Vazio → `SELECT NULL WHERE 0`. */
export function formatSqlListForIn(keys: readonly string[], schema: Record<string, string>, analysisName: string): string {
  if (keys.length === 0) {
    return 'SELECT NULL WHERE 0';
  }
  return keys.map((k) => sqlLiteral(k, schema, analysisName)).join(', ');
}

function sqlLiteral(
  k: string,
  schema: Record<string, unknown>,
  analysisName: string
): string {
  const field = schema[analysisName]?.[k as keyof typeof schema[typeof analysisName]]; typeof schema[typeof analysisName]

  if (typeof field === 'number') {
    return k;
  }

  return `'${k.replace(/'/g, "''")}'`;
}

/**
 * Substitui `${Analise}` (ramo true por defeito), `${Analise.true}`, `${Analise.false}`.
 */
export function expandQueryPlaceholders(query: string, store: OutcomeKeyStore, schema: Record<string, string>, analysisName: string): string {
  return query.replace(/\$\{([^}]+)\}/g, (full, inner: string) => {
    const p = parsePlaceholderInner(inner.trim());
    if (!p) return full;
    const bundle = store.get(p.analysisName);
    if (!bundle) {
      throw new Error(`Missing outcome keys for analysis "${p.analysisName}"`);
    }
    const branch = p.branch === 'default' ? 'true' : p.branch;
    const keys = branch === 'true' ? bundle.trueKeys : bundle.falseKeys;
    return formatSqlListForIn(keys, schema, analysisName);
  });
}
