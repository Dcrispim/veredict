import type { DataSource } from '@veredict/core';

export class MaterializedDataSource<T> implements DataSource<T> {
  constructor(private readonly data: readonly T[]) {}

  async resolve(): Promise<T[]> {
    return [...this.data];
  }
}
