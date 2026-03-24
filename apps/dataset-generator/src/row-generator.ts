import type { Faker } from '@faker-js/faker';
import type { DatasetSchema, FieldSchema } from '@veredict/utils';
import { applyMask, defaultMaskHandlers } from '@veredict/utils';

type GeneratedRaw = string | number | boolean | Date;
type FieldType = FieldSchema['type'];

abstract class FieldGenerator {
  constructor(
    private readonly types: readonly FieldType[],
    protected readonly primitiveFallback: string
  ) {}

  supports(field: FieldSchema): boolean {
    return this.types.includes(field.type);
  }

  abstract generate(
    faker: Faker,
    fieldName: string,
    field: FieldSchema,
    fieldsHandler: FieldsHandler
  ): GeneratedRaw;
}

function generateValidCPF(){
  const randomDigit = () => Math.floor(Math.random() * 10);

  // Gera os 9 primeiros dígitos
  const cpf: number[] = Array.from({ length: 9 }, randomDigit);

  // Calcula o primeiro dígito verificador
  let soma = cpf.reduce((acc, num, i) => acc + num * (10 - i), 0);
  let resto = soma % 11;
  const digito1 = resto < 2 ? 0 : 11 - resto;
  cpf.push(digito1);

  // Calcula o segundo dígito verificador
  soma = cpf.reduce((acc, num, i) => acc + num * (11 - i), 0);
  resto = soma % 11;
  const digito2 = resto < 2 ? 0 : 11 - resto;
  cpf.push(digito2);

  return cpf.join('');
}

class PrimitiveFieldGenerator extends FieldGenerator {
  constructor(
    types: readonly FieldType[],
    primitiveFallback: string,
    private readonly resolver: (
      faker: Faker,
      fieldName: string,
      field: FieldSchema
    ) => GeneratedRaw
  ) {
    super(types, primitiveFallback);
  }

  generate(faker: Faker, fieldName: string, field: FieldSchema): GeneratedRaw {
    return this.resolver(faker, fieldName, field);
  }
}

class JsonFieldGenerator extends FieldGenerator {
  constructor() {
    super(['json'], '{}');
  }

  generate(
    faker: Faker,
    _fieldName: string,
    field: FieldSchema,
    fieldsHandler: FieldsHandler
  ): GeneratedRaw {
    if (field.type !== 'json') {
      return this.primitiveFallback;
    }
    const body: Record<string, unknown> = {};
    for (const [bodyFieldName, bodyFieldSchema] of Object.entries(field.body)) {
      body[bodyFieldName] = fieldsHandler.generate(faker, bodyFieldName, bodyFieldSchema);
    }
    return JSON.stringify(body);
  }
}

class FieldsHandler {
  private readonly generators: FieldGenerator[] = [];

  addGenerator(generator: FieldGenerator): void {
    this.generators.push(generator);
  }

  generate(faker: Faker, fieldName: string, field: FieldSchema): GeneratedRaw {
    for (const generator of this.generators) {
      if (generator.supports(field)) {
        return generator.generate(faker, fieldName, field, this);
      }
    }
    throw new Error(`No field generator registered for type "${field.type}"`);
  }
}

function createFieldsHandler(): FieldsHandler {
  const fieldsHandler = new FieldsHandler();
  fieldsHandler.addGenerator(
    new PrimitiveFieldGenerator(['string'], '', (faker, fieldName, field) => {
      if (field.type !== 'string') return '';
      if (field.mask === 'cpf_mask' || fieldName === 'cpf') {
        return faker.string.numeric(11);
      }
      return faker.string.alphanumeric({ length: 16 });
    })
  );
  fieldsHandler.addGenerator(
    new PrimitiveFieldGenerator(['number'], '0', (faker, _fieldName, field) => {
      if (field.type !== 'number') return Number(0);
      const min = field.min ?? 0;
      const max = field.max ?? 100;
      return faker.number.int({ min, max });
    })
  );

  fieldsHandler.addGenerator(
    new PrimitiveFieldGenerator(['cpf'], '', (faker, _fieldName, field) => {
      if (field.type !== 'cpf') return '';
      const invalidRate = field.invalidRate ?? 0;
      const isValid = Math.random() >= invalidRate;
      if (isValid) {
        return generateValidCPF();
      }
      return faker.string.numeric(11);
    })
  );

  fieldsHandler.addGenerator(
    new PrimitiveFieldGenerator(['integer'], '0', (faker, _fieldName, field) => {
      if (field.type !== 'integer') return Number(0);
      const min = field.min ?? 1;
      const max = field.max ?? 10_000;
      return faker.number.int({ min, max });
    })
  );
  fieldsHandler.addGenerator(
    new PrimitiveFieldGenerator(['decimal'], '0.0', (faker, _fieldName, field) => {
      if (field.type !== 'decimal') return Number(0);
      const min = field.min ?? 0;
      const max = field.max ?? 10_000;
      const x = faker.number.float({ min, max });
      return Math.round(x * 100) / 100;
    })
  );
  fieldsHandler.addGenerator(
    new PrimitiveFieldGenerator(['boolean'], 'false', (faker) => faker.datatype.boolean())
  );
  fieldsHandler.addGenerator(
    new PrimitiveFieldGenerator(['date'], new Date(0).toISOString(), (faker) =>
      faker.date.recent().toISOString()
    )
  );
  fieldsHandler.addGenerator(
    new PrimitiveFieldGenerator(['datetime'], new Date(0).toISOString(), (faker) =>
      faker.date.recent().toISOString()
    )
  );
  fieldsHandler.addGenerator(
    new PrimitiveFieldGenerator(['enum'], '', (faker, _fieldName, field) => {
      if (field.type !== 'enum') return '';
      return faker.helpers.arrayElement(field.enumValues);
    })
  );
  fieldsHandler.addGenerator(
    new PrimitiveFieldGenerator(['uuid'], '00000000-0000-0000-0000-000000000000', (faker) =>
      faker.string.uuid()
    )
  );
  fieldsHandler.addGenerator(
    new PrimitiveFieldGenerator(['string_list'], '', (faker, _fieldName, field) => {
      if (field.type !== 'string_list') return '';
      const { listValues } = field;
      const minSize = field.minSize ?? 0;
      const maxSize = field.maxSize ?? 30;
      const size = faker.number.int({
        min: minSize,
        max: Math.max(minSize, maxSize),
      });
      if (size === 0) {
        return '';
      }
      if (Math.random() < 0.01) {
        const v = faker.helpers.arrayElement(listValues);
        return Array.from({ length: size }, () => v).join(',');
      }
      return Array.from({ length: size }, () =>
        faker.helpers.arrayElement(listValues)
      ).join(',');
    })
  );
  fieldsHandler.addGenerator(new JsonFieldGenerator());
  return fieldsHandler;
}

function ensureUnique(
  faker: Faker,
  fieldName: string,
  field: FieldSchema,
  fieldsHandler: FieldsHandler,
  raw: string | number | boolean | Date,
  used: Map<string, Set<string>>,
  maxAttempts: number
): string | number | boolean | Date {
  if (!field.unique) {
    return raw;
  }
  const set = used.get(fieldName) ?? new Set<string>();
  let current = raw;
  for (let i = 0; i < maxAttempts; i++) {
    const key =
      typeof current === 'string'
        ? current
        : current instanceof Date
          ? current.toISOString()
          : String(current);
    if (!set.has(key)) {
      set.add(key);
      used.set(fieldName, set);
      return current;
    }
    current = fieldsHandler.generate(faker, fieldName, field);
  }
  throw new Error(
    `Could not generate unique value for "${fieldName}" after ${maxAttempts} attempts`
  );
}

export async function generateRows(
  schema: DatasetSchema,
  count: number
): Promise<Record<string, unknown>[]> {
  const { faker } = await import('@faker-js/faker');
  const fieldsHandler = createFieldsHandler();
  const rows: Record<string, unknown>[] = [];
  const usedUnique = new Map<string, Set<string>>();
  for (let i = 0; i < count; i++) {
    const record: Record<string, unknown> = {};
    for (const fieldName of Object.keys(schema.fields)) {
      const field = schema.fields[fieldName];
      if (
        field.type === 'integer' &&
        field.primaryKey &&
        field.autoIncrement
      ) {
        continue;
      }
      let raw = fieldsHandler.generate(faker, fieldName, field);
      raw = ensureUnique(faker, fieldName, field, fieldsHandler, raw, usedUnique, 200);
      let value: unknown = raw;
      if (
        field.type === 'string' ||
        field.type === 'enum' ||
        field.type === 'string_list'
      ) {
        value = applyMask(String(raw), field.mask, defaultMaskHandlers);
      } else {
        value = applyMask(raw, field.mask, defaultMaskHandlers);
      }
      record[fieldName] = value;
    }
    rows.push(record);
  }
  return rows;
}
