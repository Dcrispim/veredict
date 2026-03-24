import { type Analysis, type Decision, createAnalysis } from '@veredict/core';

export type Row = Record<string, unknown>;

function rowId(row: Row): string {
  return String(row['_id'] ?? '');
}

/** Labels CPF column values as APPROVED when 11 digits (after stripping non-digits). */
export class AutomatedCpfReviewAnalysis {
  async run(data: Row[]): Promise<Analysis> {
    const results = new Map<string, Decision>();
    for (const row of data) {
      const id = rowId(row);
      const raw = String(row['cpf'] ?? '');
      const digits = raw.replace(/\D/g, '');
      const outcome = digits.length === 11 ? 'APPROVED' : 'REJECTED';
      results.set(id, { outcome });
    }
    return createAnalysis(results);
  }
}

/** Maps pendencia to fraud_score: HIGH when pendencia is truthy, else LOW. */
export class AutomatedFraudScoreAnalysis {
  async run(data: Row[]): Promise<Analysis> {
    const results = new Map<string, Decision>();
    for (const row of data) {
      const id = rowId(row);
      const p = row['pendencia'];
      const pendencia =
        p === true ||
        p === 1 ||
        p === '1' ||
        (typeof p === 'string' && p.toLowerCase() === 'true');
      const outcome = pendencia ? 'HIGH' : 'LOW';
      results.set(id, { outcome });
    }
    return createAnalysis(results);
  }
}
