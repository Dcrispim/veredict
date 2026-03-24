/**
 * Erro de parse da DSL ou de ficheiros `.veredict` / `.env.veredict` com posição para diagnóstico.
 */
export class DSLParseError extends Error {
  override readonly name = 'DSLParseError';

  constructor(
    message: string,
    readonly line: number,
    readonly column: number,
    readonly path?: string
  ) {
    super(path ? `${path}:${line}:${column}: ${message}` : `${line}:${column}: ${message}`);
  }
}
