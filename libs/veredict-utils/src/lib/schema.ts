import { z } from 'zod';

export type FieldSchema =
  | { type: 'string'; unique?: boolean; mask?: string }
  | { type: 'number'; min?: number; max?: number; unique?: boolean; mask?: string }
  | {
    type: 'integer';
    min?: number;
    max?: number;
    unique?: boolean;
    mask?: string;
    primaryKey?: boolean;
    autoIncrement?: boolean;
    foreignKey?: string;
  }
  | { type: 'decimal'; min?: number; max?: number; unique?: boolean; mask?: string }
  | { type: 'boolean'; unique?: boolean; mask?: string }
  | { type: 'date'; unique?: boolean; mask?: string }
  | { type: 'datetime'; unique?: boolean; mask?: string }
  | { type: 'enum'; enumValues: string[]; unique?: boolean; mask?: string }
  | {
    type: 'string_list';
    listValues: string[];
    minSize?: number;
    maxSize?: number;
    unique?: boolean;
    mask?: string;
  }
  | { type: 'uuid'; unique?: boolean; mask?: string }
  | { type: 'json'; body: Record<string, FieldSchema>; unique?: boolean; mask?: string }
  | { type: 'cpf'; unique?: boolean; mask?: string, invalidRate?: number };

const foreignKeyRef = z
  .string()
  .regex(
    /^[a-zA-Z_][a-zA-Z0-9_]*\.[a-zA-Z_][a-zA-Z0-9_]*$/,
    'foreignKey must be "table.column"'
  );

const fieldSchema: z.ZodType<FieldSchema> = z.lazy(() =>
  z.discriminatedUnion('type', [
    z.object({
      type: z.literal('string'),
      unique: z.boolean().optional(),
      mask: z.string().optional(),
    }),
    z.object({
      type: z.literal('number'),
      min: z.number().optional(),
      max: z.number().optional(),
      unique: z.boolean().optional(),
      mask: z.string().optional(),
    }),
    z.object({
      type: z.literal('integer'),
      min: z.number().optional(),
      max: z.number().optional(),
      unique: z.boolean().optional(),
      mask: z.string().optional(),
      primaryKey: z.boolean().optional(),
      autoIncrement: z.boolean().optional(),
      foreignKey: foreignKeyRef.optional(),
    }),
    z.object({
      type: z.literal('decimal'),
      min: z.number().optional(),
      max: z.number().optional(),
      unique: z.boolean().optional(),
      mask: z.string().optional(),
    }),
    z.object({
      type: z.literal('boolean'),
      unique: z.boolean().optional(),
      mask: z.string().optional(),
    }),
    z.object({
      type: z.literal('date'),
      unique: z.boolean().optional(),
      mask: z.string().optional(),
    }),
    z.object({
      type: z.literal('datetime'),
      unique: z.boolean().optional(),
      mask: z.string().optional(),
    }),
    z.object({
      type: z.literal('enum'),
      enumValues: z.array(z.string()).min(1, 'enumValues must have at least one value'),
      unique: z.boolean().optional(),
      mask: z.string().optional(),
    }),
    z.object({
      type: z.literal('string_list'),
      listValues: z.array(z.string()).min(1, 'listValues must have at least one value'),
      /** Quantidade mínima de itens na string gerada (independente de `listValues.length`). */
      minSize: z.number().int().min(0).optional(),
      /** Quantidade máxima de itens na string gerada. */
      maxSize: z.number().int().min(0).optional(),
      unique: z.boolean().optional(),
      mask: z.string().optional(),
    }),
    z.object({
      type: z.literal('uuid'),
      unique: z.boolean().optional(),
      mask: z.string().optional(),
    }),
    z.object({
      type: z.literal('cpf'),
      unique: z.boolean().optional(),
      mask: z.string().optional(),
      invalidRate: z.number().min(0).max(1).optional(),
    }),
    z.object({
      type: z.literal('json'),
      body: z.record(z.string(), fieldSchema),
      unique: z.boolean().optional(),
      mask: z.string().optional(),
    }),
  ])
);

export const datasetSchemaJson = z
  .object({
    table: z.string().min(1, 'table name is required'),
    fields: z.record(z.string(), fieldSchema),
  })
  .superRefine((data, ctx) => {
    let autoPkCount = 0;
    for (const [name, field] of Object.entries(data.fields)) {
      if (field.type === 'number' || field.type === 'integer' || field.type === 'decimal') {
        const min = field.min;
        const max = field.max;
        if (min !== undefined && max !== undefined && min > max) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: `Field "${name}": min must be <= max`,
            path: ['fields', name],
          });
        }
      }
      if (field.type === 'string_list') {
        const minS = field.minSize ?? 0;
        const maxS = field.maxSize ?? 30;
        if (minS > maxS) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: `Field "${name}": string_list minSize must be <= maxSize`,
            path: ['fields', name],
          });
        }
      }
      if (field.type === 'integer') {
        if (field.autoIncrement && !field.primaryKey) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: `Field "${name}": autoIncrement requires primaryKey: true`,
            path: ['fields', name],
          });
        }
        if (field.primaryKey && field.autoIncrement) {
          autoPkCount += 1;
        }
      }
    }
    if (autoPkCount > 1) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'At most one field may use primaryKey + autoIncrement',
        path: ['fields'],
      });
    }
  });

export type DatasetSchema = z.infer<typeof datasetSchemaJson>;

/** Aceita um único objeto `{ table, fields }` ou um array deles (várias tabelas no mesmo ficheiro). */
export function parseDatasetSchemas(raw: unknown): DatasetSchema[] {
  if (Array.isArray(raw)) {
    if (raw.length === 0) {
      throw new Error('Schema array must not be empty');
    }
    return raw.map((item, i) => {
      const r = datasetSchemaJson.safeParse(item);
      if (!r.success) {
        throw new Error(
          `Schema at index ${i} is invalid: ${r.error.issues.map((x) => x.message).join('; ')}`
        );
      }
      return r.data;
    });
  }
  return [datasetSchemaJson.parse(raw)];
}

/** Só aceita um objeto (não array). Para várias tabelas use `parseDatasetSchemas`. */
export function parseDatasetSchema(raw: unknown): DatasetSchema {
  if (Array.isArray(raw)) {
    throw new Error(
      'Schema must be a single object, not an array. Use parseDatasetSchemas() for multiple tables.'
    );
  }
  return datasetSchemaJson.parse(raw);
}
