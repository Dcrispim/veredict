import type { DatasourceConfig, DatasourceType } from '../config-types';

const PLACEHOLDER = /\$\{([A-Za-z_][A-Za-z0-9_]*)\}/g;

function subString(s: string): string {
  return s.replace(PLACEHOLDER, (_, name: string) => {
    const v = process.env[name];
    return v !== undefined ? v : '';
  });
}

function subRecord(r: Readonly<Record<string, string>>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(r)) {
    out[subString(k)] = subString(v);
  }
  return out;
}

/**
 * Substitui `${VAR}` nos valores; chaves são {@link DatasourceType}.
 */
export function substituteEnvVars(
  configs: ReadonlyMap<DatasourceType, DatasourceConfig>
): Map<DatasourceType, DatasourceConfig> {
  const out = new Map<DatasourceType, DatasourceConfig>();
  for (const [type, cfg] of configs) {
    const next: DatasourceConfig = {
      type: cfg.type,
      ...(cfg.path !== undefined ? { path: subString(cfg.path) } : {}),
      ...(cfg.url !== undefined ? { url: subString(cfg.url) } : {}),
      ...(cfg.host !== undefined ? { host: subString(cfg.host) } : {}),
      ...(cfg.port !== undefined ? { port: subString(cfg.port) } : {}),
      ...(cfg.user !== undefined ? { user: subString(cfg.user) } : {}),
      ...(cfg.password !== undefined ? { password: subString(cfg.password) } : {}),
      ...(cfg.database !== undefined ? { database: subString(cfg.database) } : {}),
      ...(cfg.method !== undefined ? { method: subString(cfg.method) } : {}),
      ...(cfg.headers !== undefined ? { headers: subRecord(cfg.headers) } : {}),
      ...(cfg.query !== undefined ? { query: subString(cfg.query) } : {}),
      ...(cfg.options !== undefined
        ? {
            options: substituteOptions(cfg.options),
          }
        : {}),
    };
    out.set(type, next);
  }
  return out;
}

function substituteOptions(opts: Readonly<Record<string, unknown>>): Record<string, unknown> {
  const o: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(opts)) {
    o[subString(k)] = substituteOptionValue(v);
  }
  return o;
}

function substituteOptionValue(v: unknown): unknown {
  if (typeof v === 'string') return subString(v);
  if (Array.isArray(v)) return v.map(substituteOptionValue);
  if (v !== null && typeof v === 'object') {
    return substituteOptions(v as Readonly<Record<string, unknown>>);
  }
  return v;
}
