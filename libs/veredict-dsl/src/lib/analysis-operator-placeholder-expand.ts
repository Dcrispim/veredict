import type { DslProgram, DslValue, Operation } from './ast';
import { parsePlaceholderInner } from './analysis-query-placeholders';
import type { OutcomeKeyStore } from './query-placeholder-expand';

function expandPlaceholderValue(v: DslValue, store: OutcomeKeyStore): readonly DslValue[] | null {
  if (v.kind !== 'string') return null;
  const t = v.value.trim();
  if (!t.startsWith('${') || !t.endsWith('}')) return null;
  const p = parsePlaceholderInner(t.slice(2, -1));
  if (!p) return null;
  const bundle = store.get(p.analysisName);
  if (!bundle) {
    throw new Error(`Missing outcome keys for analysis "${p.analysisName}"`);
  }
  const branch = p.branch === 'default' ? 'true' : p.branch;
  const keys = branch === 'true' ? bundle.trueKeys : bundle.falseKeys;
  return keys.map((key) => ({ kind: 'string', value: key }) as const);
}

function expandOperation(operation: Operation, store: OutcomeKeyStore): Operation {
  const op = operation.operator;
  if (!op) return operation;

  let changed = false;

  let rhs = op.rhs;
  if (rhs) {
    const expanded = expandPlaceholderValue(rhs, store);
    if (expanded) {
      rhs = expanded[0] ?? ({ kind: 'blank' } as const);
      changed = true;
    }
  }

  let rhsList = op.rhsList;
  if (rhsList) {
    const out: DslValue[] = [];
    for (const v of rhsList) {
      const expanded = expandPlaceholderValue(v, store);
      if (expanded) {
        out.push(...expanded);
        changed = true;
      } else {
        out.push(v);
      }
    }
    rhsList = out;
  }

  let compare = op.compare;
  if (compare) {
    const expanded = expandPlaceholderValue(compare.value, store);
    if (expanded) {
      compare = { ...compare, value: expanded[0] ?? ({ kind: 'blank' } as const) };
      changed = true;
    }
  }

  if (!changed) return operation;
  return {
    ...operation,
    operator: {
      ...op,
      ...(rhs !== undefined ? { rhs } : {}),
      ...(rhsList !== undefined ? { rhsList } : {}),
      ...(compare !== undefined ? { compare } : {}),
    },
  };
}

export function expandAnalysisOperatorPlaceholders(
  program: DslProgram,
  store: OutcomeKeyStore
): DslProgram {
  const filter = program.filter?.map((op) => expandOperation(op, store));
  const operations = program.operations.map((op) => expandOperation(op, store));
  return {
    ...program,
    ...(filter !== undefined ? { filter } : {}),
    operations,
  };
}
