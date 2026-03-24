export type FilterOperator = 'EQUALS' | 'IN';

export type FilterLogic = 'AND' | 'OR';

export interface FilterCondition {
  analysis: string;
  operator: FilterOperator;
  value: unknown;
}

export interface FilterDefinition {
  conditions: FilterCondition[];
  logic: FilterLogic;
}
