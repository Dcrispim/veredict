export type {
  DslProgram,
  DslAnalysisType,
  Operation,
  Subject,
  TransformDef,
  OperatorDef,
  Comparison,
  DslValue,
} from './lib/ast';

export type {
  Analysis,
  AnalysisOutcomeMapping,
  AnalysisReference,
  DatasourceAnalysisNode,
  DatasourceConfig,
  DatasourceType,
  SchemaColumnType,
  VeredictAnalysisEntry,
  VeredictDatasourceSpec,
  VeredictDocument,
  veredictFile,
} from './lib/config-types';

export { DSLParseError } from './lib/dsl-parse-error';

export { DslParser, operationProducesBoolean } from './lib/parser/dsl-parser';
export type { DslParseOptions } from './lib/parser/dsl-parser';
export { parseveredictFile } from './lib/parser/veredict-file-parser';
export { validateAnalysisQueryPlaceholders } from './lib/analysis-query-placeholders';
export type {
  ParsedAnalysisPlaceholder,
  PlaceholderBranch,
} from './lib/analysis-query-placeholders';
export { parsePlaceholderInner } from './lib/analysis-query-placeholders';
export { expandQueryPlaceholders, formatSqlListForIn } from './lib/query-placeholder-expand';
export type { OutcomeKeyStore } from './lib/query-placeholder-expand';
export {
  collectOutcomeKeys,
  labelsForAnalysis,
} from './lib/outcome-keys';
export type { DslToAnalysisLabels } from './lib/outcome-keys';
export { parseAnalysis } from './lib/parse-analysis';

export { DslExecutor } from './lib/executor/dsl-executor';
export { DslRuntime } from './lib/dsl-runtime';

export type {
  DslRow,
  DslDataSource,
  DslRowEval,
  DslExecutionResult,
} from './lib/executor/dsl-result';
export { DslBooleanRules, booleanStepsConjunction } from './lib/executor/dsl-result';

export {
  ensureDefaultOperatorsRegistered,
  getOperator,
  getTransform,
  applyTransform,
  evaluateWithOperator,
} from './lib/operators/registry';

export { parseEnvFile } from './lib/environment/parse-env-file';
export { substituteEnvVars } from './lib/environment/substitute-env-vars';
export { getveredictConfigDir, loadEnvironment } from './lib/environment/load-environment';
export type { LoadEnvironmentOptions } from './lib/environment/load-environment';

export {
  buildDataSource,
  ensureDefaultDataSourcesRegistered,
  getDataSourceFactory,
  registerDataSourceFactory,
} from './lib/adapters/datasource-registry';
export type { DataSourceBuildOverride, DataSourceFactory } from './lib/adapters/datasource-registry';

export { SqliteDslDataSource } from './lib/adapters/sqlite-dsl.datasource';
export { PostgresDslDataSource } from './lib/adapters/postgres-dsl-datasource';

export { runveredictFile } from './lib/run-veredict-file';
export type {
  RunveredictFileOptions,
  VeredictAnalysisRun,
  VeredictRunResult,
} from './lib/run-veredict-file';
