import type { DslProgram, DslAnalysisType, Operation, OperatorDef, Subject, TransformDef } from '../ast';
import { DSLParseError } from '../dsl-parse-error';
import { measureIndent } from './indent';
import { parseComparisonOp, parseDslValue } from './parse-value';
import { tokenizeLine } from './tokenize';

const COMPARISON_OPERATOR_KINDS = new Set<string>([
  'gt',
  'lt',
  'lte',
  'gte',
  'eq',
  'neq',
  'in',
  'match',
]);

export interface DslParseOptions {
  /**
   * Deslocamento de linha (0-based): linha 1 do texto DSL corresponde a `lineOffset + 1` no ficheiro agregador (ex. `.veredict`).
   */
  readonly lineOffset?: number;
}

/**
 * Indica se a operação, em tempo de execução, produz um valor booleano (passo usado em conjunções).
 */
export function operationProducesBoolean(op: Operation): boolean {
  if (!op.operator) return false;
  const k = op.operator.kind;
  if (COMPARISON_OPERATOR_KINDS.has(k)) return true;
  if (k === 'fullRepeat') return true;
  if (k === 'maxRepeat') return op.operator.compare !== undefined;
  if (k === 'sum' || k === 'avg' || k === 'count' || k === 'min' || k === 'max') {
    return op.operator.compare !== undefined;
  }
  return false;
}

function assertHasBooleanOperation(
  ops: readonly Operation[],
  firstOpLineInDsl: number,
  lineOffset: number,
  label: string
): void {
  if (!ops.some(operationProducesBoolean)) {
    throw new DSLParseError(
      `Analysis must include at least one operation that evaluates to a boolean (e.g. GT, EQ, IN, MATCH, FULL_REPEAT, or MAX_REPEAT/SUM/… with a comparison)${label}`,
      firstOpLineInDsl + lineOffset,
      1
    );
  }
}

/**
 * Converte texto DSL indentado em {@link DslProgram}.
 */
export class DslParser {
  /** Alias para o plano documentado (`parseAnalysis`). */
  parseAnalysis(dslText: string, options?: DslParseOptions): DslProgram {
    return this.parse(dslText, options);
  }

  parse(dslText: string, options?: DslParseOptions): DslProgram {
    const lineOffset = options?.lineOffset ?? 0;
    const rawLines = dslText.split(/\r?\n/);
    const numbered: { text: string; lineNumber: number }[] = [];
    for (let i = 0; i < rawLines.length; i++) {
      const text = rawLines[i]!.replace(/\s+$/, '');
      if (text.trim().length === 0) continue;
      numbered.push({ text, lineNumber: i + 1 });
    }
    if (numbered.length === 0) {
      throw new DSLParseError('DSL text is empty', 1 + lineOffset, 1);
    }

    const header = numbered[0].text.trim();
    const headerLine = numbered[0].lineNumber;
    const hm = /^(each|all|eachOne):\s*(.+)$/.exec(header);
    if (!hm) {
      throw new DSLParseError(`Expected header each|all|eachOne: Name, got: ${header}`, headerLine + lineOffset, 1);
    }
    const type = hm[1] as DslAnalysisType;
    const name = hm[2].trim();
    if (!name) {
      throw new DSLParseError('Analysis name is required', headerLine + lineOffset, 1);
    }

    const body = numbered.slice(1);
    if (body.length === 0) {
      throw new DSLParseError('Expected at least one indented instruction', headerLine + lineOffset, 1);
    }

    const bodyBase = measureIndent(body[0].text);
    let i = 0;
    let filter: Operation[] | undefined;
    let filterFirstLineInDsl: number | undefined;

    const firstTrim = body[0].text.trim();
    if (firstTrim === 'filter:') {
      if (type !== 'eachOne') {
        throw new DSLParseError('filter: block is only allowed for eachOne', body[0].lineNumber + lineOffset, 1);
      }
      const filterLineIndent = bodyBase;
      i = 1;
      const filterChildren: { text: string; lineNumber: number }[] = [];
      while (i < body.length) {
        const ind = measureIndent(body[i].text);
        if (ind <= filterLineIndent) break;
        filterChildren.push(body[i]);
        i++;
      }
      if (filterChildren.length > 0) {
        filterFirstLineInDsl = filterChildren[0].lineNumber;
      }
      filter = this.parseOperationsWithTags(filterChildren, lineOffset);
    }

    const mainPart = body.slice(i);
    if (mainPart.length === 0) {
      throw new DSLParseError('Expected main instructions after header or filter block', headerLine + lineOffset, 1);
    }

    const mainBase = measureIndent(mainPart[0].text);
    for (const line of mainPart) {
      const ind = measureIndent(line.text);
      if (ind < mainBase) {
        throw new DSLParseError('Inconsistent indentation in main instructions', line.lineNumber + lineOffset, 1);
      }
    }

    const operations = this.parseOperationsWithTags(mainPart, lineOffset);

    assertHasBooleanOperation(operations, mainPart[0].lineNumber, lineOffset, '');
    if (filter !== undefined && filter.length > 0) {
      const fl = filterFirstLineInDsl ?? mainPart[0].lineNumber;
      assertHasBooleanOperation(filter, fl, lineOffset, ' (filter)');
    }

    return { type, name, filter, operations };
  }

  private parseOperationsWithTags(
    lines: readonly { text: string; lineNumber: number }[],
    lineOffset = 0
  ): Operation[] {
    const tagToIndex = new Map<string, number>();
    const out: Operation[] = [];
    for (const e of lines) {
      const parsed = this.parseOperationLine(e.text, e.lineNumber, lineOffset, tagToIndex);
      out.push(parsed.operation);
      if (parsed.tagName !== undefined) {
        if (tagToIndex.has(parsed.tagName)) {
          throw new DSLParseError(`Duplicate operation tag "@${parsed.tagName}"`, e.lineNumber + lineOffset, 1);
        }
        tagToIndex.set(parsed.tagName, out.length - 1);
      }
    }
    return out;
  }

  parseOperationLine(
    line: string,
    lineNumberInDsl: number,
    lineOffset = 0,
    tagToIndex: ReadonlyMap<string, number> = new Map()
  ): { operation: Operation; tagName?: string } {
    const L = lineNumberInDsl + lineOffset;
    let content = line.trim();
    if (!content) {
      throw new DSLParseError('Empty operation line', L, 1);
    }
    let tagName: string | undefined;
    if (content.startsWith('@')) {
      const m = /^@([a-zA-Z_][a-zA-Z0-9_]*):(.*)$/.exec(content);
      if (!m) {
        throw new DSLParseError(
          'Invalid operation tag syntax. Use @name:<operation> with no spaces.',
          L,
          1
        );
      }
      tagName = m[1];
      content = m[2].trimStart();
      if (content.length === 0) {
        throw new DSLParseError('Operation tag requires an operation after ":"', L, 1);
      }
    }

    let subject: Subject;
    let tokens: string[];
    let i = 0;

    const quoted = this.tryParseQuotedColumnSubject(content, L);
    if (quoted !== null) {
      if (quoted.name.length === 0) {
        throw new DSLParseError('Empty quoted column name', L, 1);
      }
      subject = { kind: 'column', name: quoted.name };
      tokens = tokenizeLine(quoted.rest);
    } else {
      tokens = tokenizeLine(content);
      if (tokens.length === 0) {
        throw new DSLParseError('Empty operation line', L, 1);
      }
      subject = this.parseSubjectToken(tokens[i++], L, tagToIndex);
    }
    let transform: TransformDef | undefined;
    if (i < tokens.length && tokens[i].toUpperCase() === 'SPLIT') {
      i++;
      if (i >= tokens.length) {
        throw new DSLParseError('SPLIT requires a separator', L, 1);
      }
      const sep = tokens[i++];
      transform = { kind: 'split', params: { separator: sep } };
    }

    if (i >= tokens.length) {
      return { operation: { sourceLine: content, subject, transform }, tagName };
    }

    const operator = this.parseOperatorFromTokens(tokens, i, L);
    return { operation: { sourceLine: content, subject, transform, operator }, tagName };
  }

  /**
   * Se a linha começa com `'` ou `"`, o sujeito é o texto até ao fecho da mesma aspa;
   * o resto da linha (operador, SPLIT, etc.) é tokenizado à parte.
   */
  private tryParseQuotedColumnSubject(
    content: string,
    line: number
  ): { name: string; rest: string } | null {
    if (content.length === 0) return null;
    const q = content[0];
    if (q !== "'" && q !== '"') return null;
    for (let j = 1; j < content.length; j++) {
      if (content[j] === q) {
        const name = content.slice(1, j);
        const rest = content.slice(j + 1).trim();
        return { name, rest };
      }
    }
    throw new DSLParseError('Unclosed quote in column subject', line, 1);
  }

  private parseSubjectToken(t: string, line: number, tagToIndex: ReadonlyMap<string, number>): Subject {
    const m = /^\{(\d+)\}$/.exec(t);
    if (m) return { kind: 'reference', index: Number(m[1]) };
    const named = /^\{([a-zA-Z_][a-zA-Z0-9_]*)\}$/.exec(t);
    if (named) {
      const idx = tagToIndex.get(named[1]);
      if (idx === undefined) {
        throw new DSLParseError(`Unknown named reference: {${named[1]}}`, line, 1);
      }
      return { kind: 'reference', index: idx };
    }
    if (/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(t)) return { kind: 'column', name: t };
    throw new DSLParseError(`Invalid subject: ${t}`, line, 1);
  }

  private parseOperatorFromTokens(tokens: string[], start: number, line: number): OperatorDef {
    const rest = tokens.slice(start);
    if (rest.length === 0) {
      throw new DSLParseError('Missing operator', line, 1);
    }
    const kw = rest[0].toUpperCase();

    if (
      kw === 'GT' ||
      kw === 'LT' ||
      kw === 'EQ' ||
      kw === 'NEQ' ||
      kw === 'LTE' ||
      kw === 'GTE'
    ) {
      if (rest.length < 2) {
        throw new DSLParseError(`${kw} requires a value`, line, 1);
      }
      const kindMap: Record<string, OperatorDef['kind']> = {
        GT: 'gt',
        LT: 'lt',
        EQ: 'eq',
        NEQ: 'neq',
        LTE: 'lte',
        GTE: 'gte',
      };
      return { kind: kindMap[kw]!, rhs: parseDslValue(rest[1]) };
    }
    if (kw === 'IN') {
      const joined = rest.slice(1).join('').trim();
      const parts = joined
        .split(',')
        .map((s) => s.trim())
        .map((s) => {
          const isDoubleQuoted = s.startsWith('"') && s.endsWith('"');
          const isSingleQuoted = s.startsWith("'") && s.endsWith("'");
          if (isDoubleQuoted || isSingleQuoted) {
            return s.slice(1, -1).trim();
          }
          return s;
        })
        .filter(Boolean);
      if (parts.length === 0) {
        throw new DSLParseError('IN requires at least one value', line, 1);
      }
      return {
        kind: 'in',
        rhsList: parts.map((value) => ({ kind: 'string', value })),
      };
    }
    if (kw === 'MATCH') {
      if (rest.length < 2) {
        throw new DSLParseError('MATCH requires a regex', line, 1);
      }
      const v = parseDslValue(rest[1]);
      if (v.kind !== 'regex') {
        throw new DSLParseError('MATCH expects a /pattern/ or /pattern/flags value', line, 1);
      }
      return { kind: 'match', rhs: v };
    }
    if (kw === 'MAX_REPEAT') {
      if (rest.length === 1) return { kind: 'maxRepeat' };
      const op = parseComparisonOp(rest[1]);
      if (!op || rest.length < 3) {
        throw new DSLParseError('MAX_REPEAT optional compare: MAX_REPEAT GT 0.8', line, 1);
      }
      return {
        kind: 'maxRepeat',
        compare: { op, value: parseDslValue(rest[2]) },
      };
    }
    if (kw === 'FULL_REPEAT') {
      if (rest.length === 1) return { kind: 'fullRepeat' };
      return { kind: 'fullRepeat', rhs: parseDslValue(rest[1]) };
    }
    if (kw === 'SUM' || kw === 'AVG' || kw === 'COUNT' || kw === 'MIN' || kw === 'MAX') {
      const kind = kw.toLowerCase() as 'sum' | 'avg' | 'count' | 'min' | 'max';
      if (rest.length === 1) return { kind };
      const op = parseComparisonOp(rest[1]);
      if (!op || rest.length < 3) {
        throw new DSLParseError(`${kw} optional compare: ${kw} LT 10000`, line, 1);
      }
      return {
        kind,
        compare: { op, value: parseDslValue(rest[2]) },
      };
    }

    throw new DSLParseError(`Unknown operator: ${rest[0]}`, line, 1);
  }
}
