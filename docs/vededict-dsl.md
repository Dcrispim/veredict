# veredict DSL Documentation

## Introduction

veredict DSL is a declarative language for defining data analysis rules. It allows you to write **analysis files** (`.veredict`) that describe conditions to evaluate over a dataset, referencing **data sources** defined separately in environment files (`.env.veredict`). The DSL is designed to be human‑readable, indentation‑based, and extensible.

---

## File Structure

A typical veredict project contains two types of files:

- **Environment file** (`.env.veredict` or `.env.<name>.veredict`) – defines named data sources (SQLite, REST API, CSV, etc.) with connection details.
- **Analysis file** (`.veredict`) – references a data source, declares the schema of the data, and defines the analysis logic.

```
project/
├── .env.veredict                # default environment
├── .env.prod.veredict           # production environment
└── my-analysis.veredict         # analysis file
```

---

## Environment Files (`.env.veredict`)

Environment files define named data sources. Each data source is a block starting with `datasource:` followed by a name, then indented key‑value pairs.

### Syntax

```text
datasource: <name>
    type: <type>               # sqlite | postgres | rest | csv | json
    path: <path>               # for file-based sources
    url: <url>                 # for REST endpoints
    method: <GET|POST|...>     # for REST, default GET
    headers:                   # optional headers (for REST)
        key: value
    options:                   # type-specific options
        key: value
```

Values can contain environment variables: `${VAR}` will be replaced at runtime.

### Example

```text
datasource: principal
    type: sqlite
    path: ${DB_PATH}
    options:
        readonly: true

datasource: api_clientes
    type: rest
    url: https://api.example.com/clientes
    method: GET
    headers:
        Authorization: Bearer ${API_TOKEN}
```

### Multiple Environments

You can have different environment files for different contexts (e.g., `.env.dev.veredict`, `.env.prod.veredict`). The active environment is selected by the `veredict_ENV` environment variable or a CLI flag.

---

## Analysis Files (`.veredict`)

An analysis file consists of a **data source reference** and an **analysis definition**.

### Structure

```text
datasource: <name>
    query: <query>             # SQL query or endpoint path
    schema:                    # column type definitions
        column1: number
        column2: string
        ...

<type>: <name>
    [filter:]
        condition1
        condition2
    instruction1
    instruction2
    ...
```

- `datasource: <name>` – references a data source defined in the active environment file.
- `query` – the SQL query (for SQL sources) or the endpoint (for REST). Optional if the source already defines a query.
- `schema` – maps column names to types (`number`, `string`, `boolean`). Used for data validation.
- `<type>` – one of `each`, `all`, or `eachOne`.
- `<name>` – a name for the analysis (used in logs and reports).
- `filter:` – optional block for `eachOne` analyses, containing conditions that determine which rows are processed.
- **Instructions** – each line is an operation (subject + optional transform + optional operator).

### Example

```text
datasource: principal
    query: SELECT * FROM purchases
    schema:
        id: number
        user_id: number
        product_id: number
        quantity: number
        total_price: number
        provider_key: string
        method_key: string
        items: string
        status: number

each: SalesAnalysis
    quantity GT 10
    items SPLIT ','
    {1} FULL_REPEAT $ANY
    status EQ 1
```

---

## Syntax Details

### Instruction

An instruction is a line with the following format:

```
<subject> [<transform>] [<operator>]
```

- **subject** – either a column name (e.g., `quantity`) or a reference `{n}` to the result of the n‑th previous instruction (0‑based).
- **transform** – currently only `SPLIT <separator>` (e.g., `SPLIT ','`), which converts a string into an array.
- **operator** – defines the operation to apply to the subject’s value. If omitted, the value is stored for future references but does not contribute to the final boolean result.

### Operators

| Category | Syntax | Description |
|----------|--------|-------------|
| **Comparison** | `GT <value>` | Greater than |
| | `LT <value>` | Less than |
| | `EQ <value>` | Equal to |
| | `NEQ <value>` | Not equal to |
| | `IN <value1>,<value2>,...` | Value is in the list |
| | `MATCH <regex>` | Value matches the regular expression |
| **Repeat** | `MAX_REPEAT [<comparison>]` | Returns the fraction of the most repeated element in an array. If a comparison (e.g., `GT 0.8`) is given, returns boolean. |
| | `FULL_REPEAT [<value>]` | Returns `true` if all elements of the array are equal. If a value is given (e.g., `$ANY`), checks that the repeated value equals that value (or ignores if `$ANY`). |
| **Aggregate** (only for `all`) | `SUM [<comparison>]` | Sum of the column values. |
| | `AVG [<comparison>]` | Average. |
| | `COUNT [<comparison>]` | Number of rows. |
| | `MIN [<comparison>]` | Minimum value. |
| | `MAX [<comparison>]` | Maximum value. |

### Transforms

| Transform | Syntax | Description |
|-----------|--------|-------------|
| `SPLIT` | `SPLIT <separator>` | Splits a string into an array using the separator. |

### Constants

| Constant | Description |
|----------|-------------|
| `$ANY`   | Used with `FULL_REPEAT` to mean “any value”. |
| `$BLANK` | Represents an empty value (`null`, `undefined`, empty string). |

---

### Evaluation Semantics

#### `each` Analysis

- For each row in the dataset, instructions are executed sequentially.
- The result of each instruction is stored in an array (available for references `{n}`).
- Instructions that include an **operator** produce a value (any type). Only those results that are **boolean** are considered for the final outcome.
- The row’s final outcome is the **logical AND** of all boolean results. If there are no boolean results, the row is considered `true` (by convention, all rows are accepted if no condition is defined).
- The analysis returns a **boolean** per row: `true` if all conditions pass, `false` otherwise.

> **Note:** In the POC context, `true` is interpreted as `"approved"` and `false` as `"suspect"`. This mapping is application‑specific and not part of the DSL.

#### `all` Analysis

- The entire dataset is evaluated as a single unit.
- Instructions typically use aggregate operators (`SUM`, `AVG`, etc.) applied to the subject column.
- The final outcome is a single boolean after applying any optional comparison.
- The analysis returns `true` if the aggregate condition holds, otherwise `false`.

#### `eachOne` Analysis

- Same as `each`, but only rows that pass the optional `filter:` block are processed.
- The filter block is evaluated for every row (using the same boolean semantics as `each`); rows that yield `true` are passed to the main analysis.
- References `{n}` in the main analysis refer to instruction results **within the filtered row** (the order of instructions inside the analysis, not the original dataset index).
- The final result is a boolean per filtered row.

---

## Examples

### 1. Basic `each` with two conditions

```text
each: SimpleCheck
    quantity GT 10
    status EQ 1
```

Row is approved if `quantity > 10` **and** `status == 1`.

### 2. Using `SPLIT` and `MAX_REPEAT`

```text
each: ItemRepeat
    items SPLIT ','
    {0} MAX_REPEAT GT 0.8
```

- First instruction splits `items` into an array and stores it.
- Second instruction takes that array (`{0}`) and checks if more than 80% of its elements are the same.

### 3. Referencing a previous instruction’s result

```text
each: FullRepeatCheck
    items SPLIT ','
    {0} FULL_REPEAT $ANY
```

- First instruction splits `items` into an array.
- Second instruction checks if all elements of that array are identical (any value).

### 4. `all` with aggregate

```text
all: TotalCheck
    quantity SUM LT 10000
```

Approved if the sum of all `quantity` values is less than 10000.

### 5. `eachOne` with filter

```text
eachOne: FilteredAnalysis
    filter:
        status NEQ 9
        items NEQ $BLANK
    quantity GT 10
    items SPLIT ','
    {1} FULL_REPEAT $ANY
    status EQ 1
```

Only rows where `status != 9` and `items` is not blank are considered. The main analysis then applies the same logic as in example 3.

---

## Running Analyses

### Command Line

Assuming you have a CLI tool (e.g., `veredict`), you can run:

```bash
veredict run my-analysis.veredict --env prod
```

The tool will:
- Load the environment file `.env.prod.veredict` (or `.env.veredict` if no env specified).
- Parse the analysis file.
- Build the data source.
- Execute the analysis and output the results.

### Programmatic Use

```ts
import { runveredictFile } from '@veredict/dsl';

const result = await runveredictFile('./my-analysis.veredict', 'prod');
console.log(result);
```

---

## Extending the DSL (for Developers)

The DSL is designed to be extensible. New operators, transforms, and data source types can be added without modifying the core.

### Adding a New Operator

1. Create a class extending `Operator`:
   ```ts
   export class MyOperator extends Operator {
     kind = 'myOp';
     protected _evaluate(value: any, params?: any): any {
       // your logic
       return ...;
     }
   }
   ```
2. Register it in the `operators` library:
   ```ts
   import { OperatorRegistry } from '@veredict/dsl/operators';
   OperatorRegistry.registerOperator('myOp', MyOperator);
   ```

### Adding a New Transform

Similar process, but extend `Transform` and register with `OperatorRegistry.registerTransform`.

### Adding a New Data Source Type

1. Implement a factory class:
   ```ts
   export class MyDataSourceFactory implements DataSourceFactory {
     type = 'myType';
     build(config: DatasourceConfig, override?: any): DataSource {
       // build and return a DataSource instance
     }
   }
   ```
2. Register it in the `adapters` library:
   ```ts
   import { DataSourceRegistry } from '@veredict/dsl/adapters';
   DataSourceRegistry.register('myType', new MyDataSourceFactory());
   ```

---

## Conclusion

veredict DSL provides a clean, declarative way to define data analyses. By separating environment configuration from analysis logic, it promotes reusability and security. The extensible design ensures that the language can grow with your needs. Happy analyzing!