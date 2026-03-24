import type { DslAnalysisType, DslProgram } from './ast';

export type DatasourceType = 'sqlite' | 'postgres' | 'rest' | 'csv' | 'json';

export interface DatasourceConfig {
  readonly type: DatasourceType;
  readonly path?: string;
  readonly url?: string;
  readonly host?: string;
  readonly port?: string;
  readonly user?: string;
  readonly password?: string;
  readonly database?: string;
  readonly method?: string;
  readonly headers?: Readonly<Record<string, string>>;
  readonly query?: string;
  readonly options?: Readonly<Record<string, unknown>>;
}

export type SchemaColumnType =
  | 'number'
  | 'string'
  | 'boolean'
  | 'number[]'
  | 'string[]'
  | 'boolean[]';

/**
 * Definição de datasource no `.veredict`: tipo, SQL e schema.
 * A ligação (path, url, …) vem do `.env.veredict` no bloco `datasource: <tipo>` com o mesmo `type`.
 */
export interface VeredictDatasourceSpec {
  readonly type: DatasourceType;
  readonly query?: string;
  readonly path?: string;
  readonly url?: string;
  readonly method?: string;
  readonly headers?: Readonly<Record<string, string>>;
  readonly schema?: Readonly<Record<string, SchemaColumnType>>;
}

/**
 * Mapeamento de `result:` por nome de análise: rótulos para arrays true/false e chave opcional.
 */
export interface AnalysisOutcomeMapping {
  readonly trueLabel: string;
  readonly falseLabel: string;
  readonly keyColumn?: string;
}

/** Placeholder para referências cruzadas entre análises (futuro). */
export interface AnalysisReference {
  readonly _future?: never;
}

/**
 * Por datasource: análises ordenadas e lista de referências (vazia até haver sintaxe).
 */
export interface DatasourceAnalysisNode {
  readonly connectionProfile: string;
  readonly analyses: readonly VeredictAnalysisEntry[];
  readonly analysisReferences: readonly AnalysisReference[];
}

/**
 * Uma análise declarada no `.veredict`.
 */
export interface VeredictAnalysisEntry {
  readonly analysisKind: DslAnalysisType;
  readonly connectionProfile: string;
  /** Nome canónico (único no ficheiro); se omitido no ficheiro: `<datasource>.analysis<index>`. */
  readonly name: string;
  readonly program: DslProgram;
  /** Ordem de aparição no ficheiro (execução sequencial). */
  readonly fileOrder: number;
  /** Linha do cabeçalho `each.<ds>:` / `all.<ds>:` (1-based no ficheiro). */
  readonly headerLineNumber: number;
}

/**
 * Conteúdo parseado de um `.veredict` com múltiplos datasources e análises.
 */
export interface VeredictDocument {
  /** Perfil de ligação → spec (query, schema, type). */
  readonly datasources: Readonly<Record<string, VeredictDatasourceSpec>>;
  /** Ordem estável da primeira ocorrência de cada datasource no ficheiro. */
  readonly datasourceOrder: readonly string[];
  readonly analyses: readonly VeredictAnalysisEntry[];
  /** De `result:`: nome de análise → mapeamento de rótulos. */
  readonly outcomeMappings: Readonly<Record<string, AnalysisOutcomeMapping>>;
  /** Parentesco datasource → análises + referências vazias. */
  readonly parentageMap: Readonly<Record<string, DatasourceAnalysisNode>>;
}

/**
 * @deprecated Use {@link VeredictDocument}. Mantido para compatibilidade de tipos legados.
 */
export interface veredictFile {
  readonly connectionProfile: string;
  readonly datasource: VeredictDatasourceSpec;
  readonly analysisText: string;
  readonly program: DslProgram;
}

/** Alias semântico para {@link DslProgram}. */
export type Analysis = DslProgram;
