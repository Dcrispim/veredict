import { readFileSync, writeFileSync } from 'node:fs';

export function readJsonFile(path: string): unknown {
  const text = readFileSync(path, 'utf-8');
  return JSON.parse(text) as unknown;
}

export function writeJsonFile(path: string, data: unknown): void {
  writeFileSync(path, `${JSON.stringify(data, null, 2)}\n`, 'utf-8');
}
