import type { DslProgram } from './ast';
import type { DslParseOptions } from './parser/dsl-parser';
import { DslParser } from './parser/dsl-parser';

export function parseAnalysis(
  dslText: string,
  parser: DslParser = new DslParser(),
  options?: DslParseOptions
): DslProgram {
  return parser.parse(dslText, options);
}
