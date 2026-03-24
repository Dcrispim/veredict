import { z } from 'zod';

import type { SchemaColumnType } from '../config-types';

/**
 * Converte o mapa de schema do `.veredict` num schema Zod para validação de linhas.
 */
export function buildZodSchema(
  schema?: Readonly<Record<string, SchemaColumnType>>
): z.ZodType<Record<string, unknown>> {
  if (!schema || Object.keys(schema).length === 0) {
    return z.record(z.string(), z.unknown());
  }
  const shape: Record<string, z.ZodTypeAny> = {};
  for (const [k, v] of Object.entries(schema)) {
    if (v === 'number') shape[k] = z.coerce.number();
    else if (v === 'string') shape[k] = z.string();
    else if (v === 'boolean') shape[k] = z.coerce.boolean();
    else if (v === 'number[]') shape[k] = z.array(z.coerce.number());
    else if (v === 'string[]') shape[k] = z.array(z.string());
    else shape[k] = z.array(z.coerce.boolean());
  }
  return z.object(shape).passthrough();
}
