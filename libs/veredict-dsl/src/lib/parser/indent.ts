export function measureIndent(line: string): number {
  let n = 0;
  for (const c of line) {
    if (c === ' ') n++;
    else if (c === '\t') n += 2;
    else break;
  }
  return n;
}

export interface LineWithIndex {
  readonly text: string;
  /** 1-based line number in the original source. */
  readonly lineNumber: number;
}

export function splitLinesWithIndices(source: string): LineWithIndex[] {
  const raw = source.split(/\r?\n/);
  const out: LineWithIndex[] = [];
  for (let i = 0; i < raw.length; i++) {
    out.push({ text: raw[i]!.replace(/\s+$/, ''), lineNumber: i + 1 });
  }
  return out;
}
