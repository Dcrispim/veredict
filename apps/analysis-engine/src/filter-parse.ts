import type { FilterDefinition } from '@veredict/core';
import { z } from 'zod';

const conditionSchema = z
  .object({
    analysis: z.string().min(1),
    operator: z.enum(['EQUALS', 'IN']),
    value: z.union([z.string(), z.number(), z.boolean(), z.array(z.string())]),
  })
  .superRefine((cond, ctx) => {
    if (cond.operator === 'IN' && !Array.isArray(cond.value)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'IN operator requires value to be an array of strings',
        path: ['value'],
      });
    }
  });

export const filterDefinitionSchema = z.object({
  conditions: z.array(conditionSchema).min(1),
  logic: z.enum(['AND', 'OR']),
});

export function parseFilterDefinition(raw: unknown): FilterDefinition {
  return filterDefinitionSchema.parse(raw);
}
