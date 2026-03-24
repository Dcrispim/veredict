import { readJsonFile } from '@veredict/io';
import { parseDatasetSchemas, type DatasetSchema } from '@veredict/utils';

export function loadDatasetSchemasFromPath(path: string): DatasetSchema[] {
  return parseDatasetSchemas(readJsonFile(path));
}
