import {
  validateAnalysisOperatorPlaceholders,
  validateAnalysisQueryPlaceholders,
} from '../analysis-query-placeholders';
import type {
  AnalysisOutcomeMapping,
  DatasourceAnalysisNode,
  DatasourceType,
  SchemaColumnType,
  VeredictAnalysisEntry,
  VeredictDatasourceSpec,
  VeredictDocument,
} from '../config-types';
import { DSLParseError } from '../dsl-parse-error';
import type { DslAnalysisType } from '../ast';
import { DslParser } from './dsl-parser';
import { measureIndent, splitLinesWithIndices, type LineWithIndex } from './indent';

function isCommentOrEmpty(trimmed: string): boolean {
  return trimmed.length === 0 || trimmed.startsWith('#');
}

function minIndentOf(lines: LineWithIndex[]): number {
  let m = Number.POSITIVE_INFINITY;
  for (const l of lines) {
    const t = l.text.trim();
    if (t.length === 0 || t.startsWith('#')) continue;
    m = Math.min(m, measureIndent(l.text));
  }
  return Number.isFinite(m) ? m : 0;
}

function dedentBlock(lines: LineWithIndex[]): string {
  const nonEmpty = lines.filter((l) => l.text.trim().length > 0 && !l.text.trim().startsWith('#'));
  if (nonEmpty.length === 0) return '';
  const minI = Math.min(...nonEmpty.map((l) => measureIndent(l.text)));
  return nonEmpty.map((l) => l.text.slice(minI)).join('\n');
}

function parseKeyValue(trimmed: string): { key: string; value: string } | null {
  const idx = trimmed.indexOf(':');
  if (idx <= 0) return null;
  const key = trimmed.slice(0, idx).trim();
  const value = trimmed.slice(idx + 1).trim();
  if (!key) return null;
  return { key, value };
}

const SCHEMA_TYPES = new Set<string>([
  'number',
  'string',
  'boolean',
  'number[]',
  'string[]',
  'boolean[]',
]);

const ALLOWED_TYPES: readonly DatasourceType[] = [
  'sqlite',
  'postgres',
  'rest',
  'csv',
  'json',
];

const ANALYSIS_HEADER_RE = /^(each|eachOne|all)\.([^:]+):\s*(.*)$/i;

function parseSchemaBlock(lines: LineWithIndex[]): Readonly<Record<string, SchemaColumnType>> {
  const out: Record<string, SchemaColumnType> = {};
  for (const line of lines) {
    const t = line.text.trim();
    if (t.length === 0 || t.startsWith('#')) continue;
    const idx = t.indexOf(':');
    if (idx <= 0) {
      throw new DSLParseError(`Invalid schema line: ${t}`, line.lineNumber, measureIndent(line.text) + 1);
    }
    const col = t.slice(0, idx).trim();
    const typ = t.slice(idx + 1).trim().toLowerCase();
    if (!col || !SCHEMA_TYPES.has(typ)) {
      throw new DSLParseError(
        `Schema column must be name: number|string|boolean|number[]|string[]|boolean[], got: ${t}`,
        line.lineNumber,
        1
      );
    }
    out[col] = typ as SchemaColumnType;
  }
  return out;
}

/**
 * Para `sqlite` e `postgres`, o texto da query começa em `query:` e termina no primeiro `;` (SQL pode ocupar várias linhas).
 * Coloque `type: sqlite` ou `type: postgres` **antes** de `query:` quando usar SQL multi-linha.
 */
function parseSqlQueryUntilSemicolon(
  blockLines: LineWithIndex[],
  queryLineIndex: number
): { query: string; nextIndex: number } {
  const startLine = blockLines[queryLineIndex]!;
  const trimmed = startLine.text.trim();
  const colonIdx = trimmed.indexOf(':');
  if (colonIdx < 0 || trimmed.slice(0, colonIdx).trim().toLowerCase() !== 'query') {
    throw new DSLParseError('Expected query:', startLine.lineNumber, 1);
  }
  const afterQuery = trimmed.slice(colonIdx + 1).trim();
  const parts: string[] = [];
  if (afterQuery.length > 0) {
    parts.push(afterQuery);
  }
  let combined = parts.join('\n');
  let idx = queryLineIndex + 1;
  while (!combined.includes(';') && idx < blockLines.length) {
    parts.push(blockLines[idx]!.text);
    combined = parts.join('\n');
    idx++;
  }
  if (!combined.includes(';')) {
    throw new DSLParseError(
      "datasource query must end with ';' (sqlite/postgres multi-line SQL)",
      startLine.lineNumber,
      1
    );
  }
  const semiPos = combined.indexOf(';');
  const query = combined.slice(0, semiPos + 1).trim();
  return { query, nextIndex: idx };
}

function parseDatasourceSpecBlock(blockLines: LineWithIndex[]): VeredictDatasourceSpec {
  let type: DatasourceType | undefined;
  let query: string | undefined;
  let path: string | undefined;
  let url: string | undefined;
  let method: string | undefined;
  let headers: Readonly<Record<string, string>> | undefined;
  let schema: Readonly<Record<string, SchemaColumnType>> | undefined;
  let i = 0;
  while (i < blockLines.length) {
    const line = blockLines[i]!;
    const trimmed = line.text.trim();
    if (!trimmed || trimmed.startsWith('#')) {
      i++;
      continue;
    }
    const lower = trimmed.toLowerCase();
    if (lower === 'schema:' || lower.startsWith('schema:')) {
      const schemaLineIndent = measureIndent(line.text);
      const rest = trimmed.slice(trimmed.indexOf(':') + 1).trim();
      i++;
      if (rest.length > 0) {
        throw new DSLParseError('schema must be a block (use schema: then indented rows)', line.lineNumber, 1);
      }
      const subLines: LineWithIndex[] = [];
      while (i < blockLines.length) {
        const next = blockLines[i]!;
        if (measureIndent(next.text) <= schemaLineIndent) break;
        subLines.push(next);
        i++;
      }
      schema = parseSchemaBlock(subLines);
      continue;
    }
    const kv = parseKeyValue(trimmed);
    if (!kv) {
      throw new DSLParseError(`Invalid line in datasource block: ${trimmed.slice(0, 80)}`, line.lineNumber, 1);
    }
    const k = kv.key.toLowerCase();
    if (k === 'type') {
      const t = kv.value as DatasourceType;
      if (!ALLOWED_TYPES.includes(t)) {
        throw new DSLParseError(`Unknown datasource type: ${kv.value}`, line.lineNumber, 1);
      }
      type = t;
      i++;
    } else if (k === 'query') {
      if (type === 'sqlite' || type === 'postgres') {
        const parsed = parseSqlQueryUntilSemicolon(blockLines, i);
        query = parsed.query;
        i = parsed.nextIndex;
      } else {
        query = kv.value;
        i++;
      }
    } else if (k === 'path') {
      path = kv.value;
      i++;
    } else if (k === 'url') {
      url = kv.value;
      i++;
    } else if (k === 'method') {
      method = kv.value;
      i++;
    } else if (k === 'headers') {
      try {
        const parsed = JSON.parse(kv.value) as unknown;
        if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
          throw new Error('headers must be a JSON object');
        }
        const out: Record<string, string> = {};
        for (const [hk, hv] of Object.entries(parsed as Record<string, unknown>)) {
          if (typeof hv !== 'string') {
            throw new Error(`header "${hk}" must be string`);
          }
          out[hk] = hv;
        }
        headers = out;
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        throw new DSLParseError(`Invalid headers in datasource block: ${msg}`, line.lineNumber, 1);
      }
      i++;
    } else {
      throw new DSLParseError(`Unknown key in datasource block: ${k}`, line.lineNumber, 1);
    }
  }
  const errLine = blockLines[0]?.lineNumber ?? 1;
  if (!type) {
    throw new DSLParseError('datasource block requires type:', errLine, 1);
  }
  if (type === 'sqlite' || type === 'postgres') {
    if (!query || !query.trim()) {
      throw new DSLParseError('datasource block requires query:', errLine, 1);
    }
  }
  // `path` / `url` podem vir só do `.env.veredict` (perfil homónimo); não obrigar aqui.
  if (type === 'rest' && (!url || !url.trim())) {
    throw new DSLParseError('datasource block type "rest" requires url:', errLine, 1);
  }
  return {
    type,
    ...(query !== undefined ? { query: query.trim() } : {}),
    ...(path !== undefined ? { path: path.trim() } : {}),
    ...(url !== undefined ? { url: url.trim() } : {}),
    ...(method !== undefined ? { method: method.trim() } : {}),
    ...(headers !== undefined ? { headers } : {}),
    ...(schema !== undefined ? { schema } : {}),
  };
}

function parseOutcomeInnerBlock(
  lines: LineWithIndex[],
  analysisName: string,
  lineForErr: number
): AnalysisOutcomeMapping {
  let trueLabel: string | undefined;
  let falseLabel: string | undefined;
  let keyColumn: string | undefined;
  for (const line of lines) {
    const t = line.text.trim();
    if (!t || t.startsWith('#')) continue;
    const kv = parseKeyValue(t);
    if (!kv) {
      throw new DSLParseError(`Invalid line in result for "${analysisName}": ${t}`, line.lineNumber, 1);
    }
    const k = kv.key.toLowerCase();
    if (k === 'true') trueLabel = kv.value;
    else if (k === 'false') falseLabel = kv.value;
    else if (k === 'key') keyColumn = kv.value;
    else {
      throw new DSLParseError(`Unknown key in result for "${analysisName}": ${k}`, line.lineNumber, 1);
    }
  }
  if (!trueLabel || !falseLabel) {
    throw new DSLParseError(
      `result block for "${analysisName}" requires true: and false:`,
      lineForErr,
      1
    );
  }
  return {
    trueLabel,
    falseLabel,
    ...(keyColumn !== undefined ? { keyColumn } : {}),
  };
}

function parseResultBlock(bodyLines: LineWithIndex[], resultHeaderLine: number): Readonly<Record<string, AnalysisOutcomeMapping>> {
  if (bodyLines.length === 0) return {};
  const nonEmpty = bodyLines.filter((l) => l.text.trim().length > 0 && !l.text.trim().startsWith('#'));
  if (nonEmpty.length === 0) return {};
  const minI = Math.min(...nonEmpty.map((l) => measureIndent(l.text)));
  const out: Record<string, AnalysisOutcomeMapping> = {};
  let i = 0;
  while (i < nonEmpty.length) {
    const line = nonEmpty[i]!;
    if (measureIndent(line.text) !== minI) {
      throw new DSLParseError(
        `Unexpected indentation in result block: ${line.text.trim()}`,
        line.lineNumber,
        1
      );
    }
    const trimmed = line.text.trim();
    const colonIdx = trimmed.indexOf(':');
    if (colonIdx <= 0) {
      throw new DSLParseError(`Expected analysis name: in result block, got: ${trimmed}`, line.lineNumber, 1);
    }
    const analysisName = trimmed.slice(0, colonIdx).trim();
    const rest = trimmed.slice(colonIdx + 1).trim();
    if (!analysisName) {
      throw new DSLParseError('Empty analysis name in result block', line.lineNumber, 1);
    }
    if (rest.length > 0) {
      throw new DSLParseError(
        `result entry must use a block under "${analysisName}:", not inline content`,
        line.lineNumber,
        1
      );
    }
    const groupIndent = measureIndent(line.text);
    i++;
    const inner: LineWithIndex[] = [];
    while (i < nonEmpty.length) {
      const next = nonEmpty[i]!;
      if (measureIndent(next.text) <= groupIndent) break;
      inner.push(next);
      i++;
    }
    out[analysisName] = parseOutcomeInnerBlock(inner, analysisName, line.lineNumber);
  }
  return out;
}

type SegmentedBlock =
  | { kind: 'datasource'; profile: string; bodyLines: LineWithIndex[]; headerLine: number }
  | { kind: 'result'; bodyLines: LineWithIndex[]; headerLine: number }
  | {
      kind: 'analysis';
      analysisKind: DslAnalysisType;
      connectionProfile: string;
      nameRaw: string;
      bodyLines: LineWithIndex[];
      headerLine: number;
      fileOrder: number;
    };

/** True if the accumulated text from `query:` through `bodyLines` contains `;` (end of SQL). */
function sqlQueryFragmentComplete(bodyLines: LineWithIndex[], queryStartIdx: number): boolean {
  const parts: string[] = [];
  for (let j = queryStartIdx; j < bodyLines.length; j++) {
    const raw = bodyLines[j]!.text;
    const t = raw.trim();
    if (j === queryStartIdx) {
      const colonIdx = t.indexOf(':');
      parts.push(colonIdx >= 0 ? t.slice(colonIdx + 1).trim() : t);
    } else {
      parts.push(raw);
    }
  }
  return parts.join('\n').includes(';');
}

function segmentTopLevelBlocks(lines: LineWithIndex[], base: number): SegmentedBlock[] {
  const blocks: SegmentedBlock[] = [];
  let i = 0;
  let fileOrder = 0;
  while (i < lines.length) {
    const line = lines[i]!;
    if (measureIndent(line.text) !== base) {
      throw new DSLParseError(
        `Unexpected indentation at top level: ${line.text.trim()}`,
        line.lineNumber,
        measureIndent(line.text) + 1
      );
    }
    const trimmed = line.text.trim();
    const lower = trimmed.toLowerCase();
    const headerIndent = measureIndent(line.text);
    i++;

    if (lower.startsWith('datasource:')) {
      const profile = trimmed.slice('datasource:'.length).trim();
      if (!profile) {
        throw new DSLParseError('datasource name is required', line.lineNumber, 1);
      }
      const bodyLines: LineWithIndex[] = [];
      while (i < lines.length) {
        const next = lines[i]!;
        if (measureIndent(next.text) <= headerIndent) break;
        bodyLines.push(next);
        i++;
        const trimmedNext = next.text.trim();
        const lowerQ = trimmedNext.toLowerCase();
        if (lowerQ.startsWith('query:')) {
          const colonIdx = trimmedNext.indexOf(':');
          const afterColon =
            colonIdx >= 0 ? trimmedNext.slice(colonIdx + 1).trim() : '';
          if (!afterColon.includes(';')) {
            const queryStartIdx = bodyLines.length - 1;
            while (!sqlQueryFragmentComplete(bodyLines, queryStartIdx) && i < lines.length) {
              bodyLines.push(lines[i]!);
              i++;
            }
            if (!sqlQueryFragmentComplete(bodyLines, queryStartIdx)) {
              throw new DSLParseError(
                "datasource query must end with ';' (before next top-level block or end of file)",
                next.lineNumber,
                1
              );
            }
          }
        }
      }
      if (bodyLines.length === 0) {
        throw new DSLParseError(
          'datasource: must be followed by an indented block (type, query, schema)',
          line.lineNumber,
          1
        );
      }
      blocks.push({ kind: 'datasource', profile, bodyLines, headerLine: line.lineNumber });
      continue;
    }

    if (lower === 'result:' || lower.startsWith('result:')) {
      const rest = trimmed.slice(trimmed.indexOf(':') + 1).trim();
      if (rest.length > 0) {
        throw new DSLParseError('result: must be followed by an indented block', line.lineNumber, 1);
      }
      const bodyLines: LineWithIndex[] = [];
      while (i < lines.length) {
        const next = lines[i]!;
        if (measureIndent(next.text) <= headerIndent) break;
        bodyLines.push(next);
        i++;
      }
      blocks.push({ kind: 'result', bodyLines, headerLine: line.lineNumber });
      continue;
    }

    const hm = ANALYSIS_HEADER_RE.exec(trimmed);
    if (hm) {
      const analysisKind = hm[1]!.toLowerCase() as 'each' | 'eachone' | 'all';
      const ak: DslAnalysisType = analysisKind === 'eachone' ? 'eachOne' : analysisKind;
      const connectionProfile = hm[2]!.trim();
      if (!connectionProfile) {
        throw new DSLParseError('datasource profile in analysis header is required', line.lineNumber, 1);
      }
      const nameRaw = hm[3]!.trim();
      const bodyLines: LineWithIndex[] = [];
      while (i < lines.length) {
        const next = lines[i]!;
        if (measureIndent(next.text) <= headerIndent) break;
        bodyLines.push(next);
        i++;
      }
      blocks.push({
        kind: 'analysis',
        analysisKind: ak,
        connectionProfile,
        nameRaw,
        bodyLines,
        headerLine: line.lineNumber,
        fileOrder: fileOrder++,
      });
      continue;
    }

    throw new DSLParseError(
      `Unknown top-level block: ${trimmed.slice(0, 80)}`,
      line.lineNumber,
      1
    );
  }
  return blocks;
}

function dslParseErrorBodyMessage(e: DSLParseError): string {
  return e.message.replace(/^\d+:\d+:\s*/, '');
}

/** Linha do ficheiro para erro DSL quando o texto foi `each: Name\\n` + corpo (cabeçalho real é `each.ds:`). */
function mapSyntheticDslLineToFileLine(
  dslLine: number,
  headerLine: number,
  bodyNonEmpty: LineWithIndex[]
): number {
  if (dslLine <= 1) return headerLine;
  const i = dslLine - 2;
  if (i >= 0 && i < bodyNonEmpty.length) return bodyNonEmpty[i]!.lineNumber;
  return headerLine + dslLine - 1;
}

function parseAnalysisProgram(
  parser: DslParser,
  analysisText: string,
  headerLine: number,
  bodyNonEmpty: LineWithIndex[]
) {
  try {
    return parser.parse(analysisText);
  } catch (e) {
    if (e instanceof DSLParseError) {
      const fileLine = mapSyntheticDslLineToFileLine(e.line, headerLine, bodyNonEmpty);
      throw new DSLParseError(dslParseErrorBodyMessage(e), fileLine, e.column);
    }
    throw e;
  }
}

function buildParentageMap(
  datasourceOrder: readonly string[],
  analyses: readonly VeredictAnalysisEntry[]
): Readonly<Record<string, DatasourceAnalysisNode>> {
  const byDs: Record<string, VeredictAnalysisEntry[]> = {};
  for (const d of datasourceOrder) {
    byDs[d] = [];
  }
  for (const a of analyses) {
    if (!byDs[a.connectionProfile]) {
      byDs[a.connectionProfile] = [];
    }
    byDs[a.connectionProfile]!.push(a);
  }
  for (const d of datasourceOrder) {
    byDs[d]!.sort((x, y) => x.fileOrder - y.fileOrder);
  }
  const out: Record<string, DatasourceAnalysisNode> = {};
  for (const d of datasourceOrder) {
    out[d] = {
      connectionProfile: d,
      analyses: byDs[d] ?? [],
      analysisReferences: [],
    };
  }
  return out;
}

function assertReferenceOrderStub(
  datasourceOrder: readonly string[],
  _parentage: Readonly<Record<string, DatasourceAnalysisNode>>
): void {
  void datasourceOrder;
  void _parentage;
}

/**
 * Ficheiro `.veredict`: múltiplos `datasource:`, análises `each|all|eachOne.<perfil>:`, opcional `result:`.
 */
export function parseveredictFile(content: string, parser: DslParser = new DslParser()): VeredictDocument {
  const allLines = splitLinesWithIndices(content);
  const lines = allLines.filter((l) => !isCommentOrEmpty(l.text.trim()));
  if (lines.length === 0) {
    throw new DSLParseError('veredict file is empty', 1, 1);
  }

  const base = minIndentOf(lines);
  const blocks = segmentTopLevelBlocks(lines, base);

  const datasourceBlocks = blocks.filter((b): b is Extract<SegmentedBlock, { kind: 'datasource' }> => b.kind === 'datasource');
  const resultBlocks = blocks.filter((b): b is Extract<SegmentedBlock, { kind: 'result' }> => b.kind === 'result');
  const analysisBlocks = blocks.filter((b): b is Extract<SegmentedBlock, { kind: 'analysis' }> => b.kind === 'analysis');

  if (datasourceBlocks.length === 0) {
    throw new DSLParseError('veredict file must contain at least one datasource: block', 1, 1);
  }
  if (analysisBlocks.length === 0) {
    throw new DSLParseError('veredict file must contain at least one each.|all.|eachOne. block', 1, 1);
  }
  const datasources: Record<string, VeredictDatasourceSpec> = {};
  const datasourceOrder: string[] = [];
  for (const db of datasourceBlocks) {
    if (datasources[db.profile] !== undefined) {
      throw new DSLParseError(
        `duplicate datasource block for profile "${db.profile}"`,
        db.headerLine,
        1
      );
    }
    datasources[db.profile] = parseDatasourceSpecBlock(db.bodyLines);
    datasourceOrder.push(db.profile);
  }

  const mergedOutcome: Record<string, AnalysisOutcomeMapping> = {};
  for (const rb of resultBlocks) {
    const part = parseResultBlock(rb.bodyLines, rb.headerLine);
    for (const analysisName of Object.keys(part)) {
      if (mergedOutcome[analysisName] !== undefined) {
        throw new DSLParseError(
          `duplicate result mapping for analysis "${analysisName}"`,
          rb.headerLine,
          1
        );
      }
      mergedOutcome[analysisName] = part[analysisName]!;
    }
  }
  const outcomeMappings: Readonly<Record<string, AnalysisOutcomeMapping>> = mergedOutcome;

  const nameCounters: Record<string, number> = {};
  const resolvedNames: { block: (typeof analysisBlocks)[0]; name: string }[] = [];

  for (const ab of analysisBlocks) {
    if (datasources[ab.connectionProfile] === undefined) {
      throw new DSLParseError(
        `analysis references unknown datasource profile "${ab.connectionProfile}"`,
        ab.headerLine,
        1
      );
    }
    let name = ab.nameRaw;
    if (!name) {
      nameCounters[ab.connectionProfile] = (nameCounters[ab.connectionProfile] ?? 0) + 1;
      name = `${ab.connectionProfile}.analysis${nameCounters[ab.connectionProfile]}`;
    }
    resolvedNames.push({ block: ab, name });
  }

  const seenNames = new Set<string>();
  for (const { block: ab, name } of resolvedNames) {
    if (seenNames.has(name)) {
      throw new DSLParseError(`duplicate analysis name "${name}"`, ab.headerLine, 1);
    }
    seenNames.add(name);
  }

  const resultHeaderLine = resultBlocks[0]?.headerLine ?? 1;
  for (const k of Object.keys(outcomeMappings)) {
    if (!seenNames.has(k)) {
      throw new DSLParseError(`result: references unknown analysis "${k}"`, resultHeaderLine, 1);
    }
  }

  const analyses: VeredictAnalysisEntry[] = [];

  for (const { block: ab, name } of resolvedNames) {
    const bodyText = dedentBlock(ab.bodyLines);
    const bodyNonEmpty = ab.bodyLines.filter(
      (l) => l.text.trim().length > 0 && !l.text.trim().startsWith('#')
    );
    let program;
    if (bodyNonEmpty.length === 0) {
      program = {
        type: ab.analysisKind,
        name,
        operations: [],
      };
    } else {
      const dslHeader = `${ab.analysisKind}: ${name}`;
      const analysisText = `${dslHeader}\n${bodyText}`.trim();
      try {
        program = parseAnalysisProgram(parser, analysisText, ab.headerLine, bodyNonEmpty);
      } catch (e) {
        if (e instanceof DSLParseError) {
          throw e;
        }
        const msg = e instanceof Error ? e.message : String(e);
        throw new DSLParseError(`Invalid analysis DSL: ${msg}`, bodyNonEmpty[0]?.lineNumber ?? ab.headerLine, 1);
      }

      if (program.type !== ab.analysisKind) {
        throw new DSLParseError('internal parse mismatch', ab.headerLine, 1);
      }
      if (program.name !== name) {
        throw new DSLParseError('internal parse mismatch (name)', ab.headerLine, 1);
      }
    }

    analyses.push({
      analysisKind: ab.analysisKind,
      connectionProfile: ab.connectionProfile,
      name,
      program,
      fileOrder: ab.fileOrder,
      headerLineNumber: ab.headerLine,
    });
  }

  analyses.sort((a, b) => a.fileOrder - b.fileOrder);

  validateAnalysisQueryPlaceholders(datasources, analyses);
  validateAnalysisOperatorPlaceholders(analyses);

  const parentageMap = buildParentageMap(datasourceOrder, analyses);
  assertReferenceOrderStub(datasourceOrder, parentageMap);

  return {
    datasources,
    datasourceOrder,
    analyses,
    outcomeMappings,
    parentageMap,
  };
}
