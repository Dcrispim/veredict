/** Splits a line into tokens; supports single-quoted strings, `{n}`, and `/regex/flags`. */
export function tokenizeLine(line: string): string[] {
  const tokens: string[] = [];
  let i = 0;
  while (i < line.length) {
    while (i < line.length && /\s/.test(line[i])) i++;
    if (i >= line.length) break;
    const c = line[i];
    if (c === "'" || c === '"') {
      const q = c;
      i++;
      let s = '';
      while (i < line.length && line[i] !== q) s += line[i++];
      if (line[i] === q) i++;
      tokens.push(s);
    } else if (c === '{') {
      let s = '{';
      i++;
      while (i < line.length && line[i] !== '}') s += line[i++];
      if (line[i] === '}') {
        s += '}';
        i++;
      }
      tokens.push(s);
    } else if (c === '/') {
      let s = '/';
      i++;
      while (i < line.length && line[i] !== '/') s += line[i++];
      if (line[i] === '/') {
        s += '/';
        i++;
      }
      while (i < line.length && /[a-z]/i.test(line[i])) s += line[i++];
      tokens.push(s);
    } else {
      let s = '';
      while (i < line.length && !/\s/.test(line[i])) s += line[i++];
      tokens.push(s);
    }
  }
  return tokens;
}
