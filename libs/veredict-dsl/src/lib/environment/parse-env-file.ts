import type { DatasourceConfig, DatasourceType } from '../config-types';
import { DSLParseError } from '../dsl-parse-error';
import { measureIndent, splitLinesWithIndices } from '../parser/indent';

function isCommentOrEmpty(trimmed: string): boolean {
  return trimmed.length === 0 || trimmed.startsWith('#');
}

const DATASOURCE_HDR = /^datasource:\s*(.+?)\s*$/;

function parseKeyValue(trimmed: string): { key: string; value: string } | null {
  const idx = trimmed.indexOf(':');
  if (idx <= 0) return null;
  const key = trimmed.slice(0, idx).trim();
  const value = trimmed.slice(idx + 1).trim();
  if (!key) return null;
  return { key, value };
}

function parseHeadersJson(value: string): Record<string, string> {
  const parsed = JSON.parse(value) as unknown;
  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('headers must be a JSON object');
  }
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
    if (typeof v !== 'string') throw new Error(`header "${k}" must be a string`);
    out[k] = v;
  }
  return out;
}

const ALLOWED_TYPES: readonly DatasourceType[] = [
  'sqlite',
  'postgres',
  'rest',
  'csv',
  'json',
];

function isDatasourceType(s: string): s is DatasourceType {
  return (ALLOWED_TYPES as readonly string[]).includes(s);
}

/**
 * Parse de `.env.veredict`: blocos `datasource: <tipo>` (sqlite, rest, …), **um por tipo**.
 * A chave do mapa é o próprio {@link DatasourceType}.
 */
export function parseEnvFile(content: string): Map<DatasourceType, DatasourceConfig> {
  const lines = splitLinesWithIndices(content);
  const nonEmpty = lines.filter((l) => !isCommentOrEmpty(l.text.trim()));
  const result = new Map<DatasourceType, DatasourceConfig>();
  let i = 0;
  while (i < nonEmpty.length) {
    const { text, lineNumber } = nonEmpty[i]!;
    const trimmed = text.trim();
    const hm = DATASOURCE_HDR.exec(trimmed);
    if (!hm) {
      throw new DSLParseError(
        `Expected "datasource: <tipo>" at top level, got: ${trimmed.slice(0, 80)}`,
        lineNumber,
        1
      );
    }
    const headerRaw = hm[1]!.trim().toLowerCase();
    if (!headerRaw) {
      throw new DSLParseError('datasource type is empty', lineNumber, 1);
    }
    if (!isDatasourceType(headerRaw)) {
      throw new DSLParseError(
        `Invalid datasource header: "${headerRaw}". Use one of: ${ALLOWED_TYPES.join(', ')}`,
        lineNumber,
        1
      );
    }
    const dsType = headerRaw;
    if (result.has(dsType)) {
      throw new DSLParseError(
        `Duplicate datasource type "${dsType}" (only one block per type is allowed)`,
        lineNumber,
        1
      );
    }
    const headerIndent = measureIndent(text);
    i++;
    const props: Record<string, string> = {};
    while (i < nonEmpty.length) {
      const line = nonEmpty[i]!;
      const ind = measureIndent(line.text);
      if (ind <= headerIndent) break;
      const inner = line.text.trim();
      const kv = parseKeyValue(inner);
      if (!kv) {
        throw new DSLParseError(`Invalid property line: ${inner}`, line.lineNumber, ind + 1);
      }
      props[kv.key.toLowerCase()] = kv.value;
      i++;
    }
    if (props['type'] !== undefined && props['type'].toLowerCase() !== dsType) {
      throw new DSLParseError(
        `Conflicting type: header is "${dsType}" but block has type: ${props['type']}`,
        lineNumber,
        1
      );
    }
    const cfg = buildEnvDatasourceConfig(dsType, props, lineNumber);
    result.set(dsType, cfg);
  }
  return result;
}

function buildEnvDatasourceConfig(
  type: DatasourceType,
  props: Record<string, string>,
  errorLine: number
): DatasourceConfig {
  let options: Record<string, unknown> | undefined;
  if (props['options'] !== undefined) {
    try {
      options = JSON.parse(props['options']) as Record<string, unknown>;
    } catch {
      throw new DSLParseError('options must be valid JSON', errorLine, 1);
    }
  }
  let headers: Record<string, string> | undefined;
  if (props['headers'] !== undefined) {
    try {
      headers = parseHeadersJson(props['headers']);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      throw new DSLParseError(`Invalid headers: ${msg}`, errorLine, 1);
    }
  }

  const base: DatasourceConfig = {
    type,
    ...(props['path'] !== undefined ? { path: props['path'] } : {}),
    ...(props['url'] !== undefined ? { url: props['url'] } : {}),
    ...(props['host'] !== undefined ? { host: props['host'] } : {}),
    ...(props['port'] !== undefined ? { port: props['port'] } : {}),
    ...(props['user'] !== undefined ? { user: props['user'] } : {}),
    ...(props['password'] !== undefined ? { password: props['password'] } : {}),
    ...(props['database'] !== undefined ? { database: props['database'] } : {}),
    ...(props['method'] !== undefined ? { method: props['method'] } : {}),
    ...(props['query'] !== undefined ? { query: props['query'] } : {}),
    ...(headers !== undefined ? { headers } : {}),
    ...(options !== undefined ? { options } : {}),
  };

  validateConfigForType(type, base, errorLine);
  return base;
}

function validateConfigForType(type: DatasourceType, cfg: DatasourceConfig, errorLine: number): void {
  switch (type) {
    case 'sqlite':
      if (!cfg.path) {
        throw new DSLParseError('sqlite datasource requires path', errorLine, 1);
      }
      break;
    case 'postgres':
      if (!cfg.host || !cfg.user || !cfg.password || !cfg.port || !cfg.database) {
        throw new DSLParseError(
          'postgres datasource requires host, user, password, port and database',
          errorLine,
          1
        );
      }
      break;
    case 'rest':
      if (!cfg.url) {
        throw new DSLParseError('rest datasource requires url', errorLine, 1);
      }
      break;
    case 'csv':
    case 'json':
      if (!cfg.path) {
        throw new DSLParseError(`${type} datasource requires path`, errorLine, 1);
      }
      break;
    default:
      break;
  }
}
