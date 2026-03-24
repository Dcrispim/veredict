import type { DslDataSource, DslExecutionResult } from './executor/dsl-result';
import { DslExecutor } from './executor/dsl-executor';
import { DslParser } from './parser/dsl-parser';

/**
 * Orquestra {@link DslParser} + {@link DslExecutor} para parse e avaliação num único fluxo.
 */
export class DslRuntime {
  constructor(
    private readonly parser: DslParser = new DslParser(),
    private readonly executor: DslExecutor = new DslExecutor()
  ) {}

  async run(dslText: string, dataSource: DslDataSource): Promise<DslExecutionResult> {
    const program = this.parser.parse(dslText.trim());
    return this.executor.execute(program, dataSource);
  }
}
