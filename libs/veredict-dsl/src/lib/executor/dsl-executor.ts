import type { DslProgram, Operation, TransformDef } from '../ast';
import { asArray } from '../operators/coerce';
import type { EvalContext } from '../operators/eval-context';
import {
  applyTransform,
  evaluateWithOperator,
  ensureDefaultOperatorsRegistered,
} from '../operators/registry';
import {
  DslBooleanRules,
  type DslDataSource,
  type DslExecutionResult,
  type DslRow,
  type DslRowEval,
} from './dsl-result';

export type { DslRow } from './dsl-result';

/**
 * Avalia um {@link DslProgram} sobre uma {@link DslDataSource}.
 */
export class DslExecutor {
  async execute(
    program: DslProgram,
    dataSource: DslDataSource
  ): Promise<DslExecutionResult> {
    const rows = [...(await dataSource.resolve())] as DslRow[];
    if (program.type === 'all') {
      return this.executeAll(program, rows);
    }

    const evalCtx: EvalContext = { mode: 'each' };
    const out: DslRowEval[] = [];
    let idx = 0;
    for (const row of rows) {
      const key = this.rowKey(row, idx);

      if (program.type === 'eachOne') {
        const filter = program.filter ?? [];
        const filterSourceLines = filter.map((op) => op.sourceLine);
        const mainSourceLines = program.operations.map((op) => op.sourceLine);
        const filterRun = this.runRowOperations(filter, row, evalCtx);
        const filterStepResults = filterRun.stepResults;
        const filterSatisfied = DslBooleanRules.conjunction(filterStepResults);
        const mainRun = filterSatisfied
          ? this.runRowOperations(program.operations, row, evalCtx)
          : { stepResults: [] as unknown[], sourceLines: [] as string[] };
        out.push({
          rowKey: key,
          row,
          filterStepResults,
          filterSourceLines,
          filterSatisfied,
          mainStepResults: mainRun.stepResults,
          mainSourceLines: filterSatisfied ? mainRun.sourceLines : mainSourceLines,
        });
      } else {
        const mainSourceLines = program.operations.map((op) => op.sourceLine);
        const mainRun = this.runRowOperations(program.operations, row, evalCtx);
        out.push({
          rowKey: key,
          row,
          filterStepResults: [],
          filterSourceLines: [],
          filterSatisfied: true,
          mainStepResults: mainRun.stepResults,
          mainSourceLines,
        });
      }
      idx++;
    }

    return {
      kind: 'rows',
      programType: program.type,
      rows: out,
    };
  }

  private executeAll(program: DslProgram, rows: DslRow[]): DslExecutionResult {
    ensureDefaultOperatorsRegistered();
    const evalCtx: EvalContext = { mode: 'all' };
    const stepResults: unknown[] = [];
    const stepSourceLines: string[] = [];
    for (const op of program.operations) {
      let value = this.resolveSubjectAll(op.subject, rows, stepResults);
      if (op.transform) {
        value = this.applyTransformAll(value, op.transform);
      }
      if (op.operator) {
        value = evaluateWithOperator(op.operator.kind, value, op.operator, evalCtx);
      }
      stepResults.push(value);
      stepSourceLines.push(op.sourceLine);
    }
    return { kind: 'aggregate', stepResults, stepSourceLines };
  }

  private rowKey(row: DslRow, idx: number): string {
    return String((row as { id?: unknown }).id ?? idx);
  }

  private resolveSubjectRow(
    subject: Operation['subject'],
    row: DslRow,
    stepResults: unknown[]
  ): unknown {
    if (subject.kind === 'column') return row[subject.name];
    if (subject.index < 0 || subject.index >= stepResults.length) {
      throw new Error(`Invalid reference {${subject.index}} for current row`);
    }
    return stepResults[subject.index];
  }

  private resolveSubjectAll(
    subject: Operation['subject'],
    rows: DslRow[],
    stepResults: unknown[]
  ): unknown {
    if (subject.kind === 'column') {
      return rows.map((r) => r[subject.name]);
    }
    if (subject.index < 0 || subject.index >= stepResults.length) {
      throw new Error(`Invalid reference {${subject.index}} for aggregate run`);
    }
    return stepResults[subject.index];
  }

  private applyTransformAll(value: unknown, def: TransformDef): unknown {
    const arr = asArray(value);
    return arr.map((v) => applyTransform(def, v));
  }

  private runRowOperations(
    operations: readonly Operation[],
    row: DslRow,
    evalCtx: EvalContext
  ): { stepResults: unknown[]; sourceLines: string[] } {
    ensureDefaultOperatorsRegistered();
    const stepResults: unknown[] = [];
    const sourceLines: string[] = [];
    for (const op of operations) {
      let value = this.resolveSubjectRow(op.subject, row, stepResults);
      if (op.transform) {
        value = applyTransform(op.transform, value);
      }
      if (op.operator) {
        value = evaluateWithOperator(op.operator.kind, value, op.operator, evalCtx);
      }
      stepResults.push(value);
      sourceLines.push(op.sourceLine);
    }
    return { stepResults, sourceLines };
  }
}
