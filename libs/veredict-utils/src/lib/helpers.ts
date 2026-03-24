export function getKey<T extends Record<string, unknown>>(
  obj: T,
  keys: (keyof T)[]
): string {
  return keys.map((k) => String(obj[k])).join('|');
}
