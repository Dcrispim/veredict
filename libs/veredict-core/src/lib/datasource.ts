export interface DataSource<T = unknown> {
  resolve(): Promise<T[]>;
}
