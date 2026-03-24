# Verdict

Monorepo [Nx](https://nx.dev) em TypeScript para gerar datasets SQLite a partir de schemas JSON declarativos e executar um pipeline de análise e filtragem sobre esses dados.

## Visão geral

1. **dataset-generator** — lê um schema JSON (tipos, enums, máscaras, unicidade), cria tabelas SQLite e insere linhas sintéticas (Faker).
2. **analysis-engine** — trata o SQLite como `DataSource`, executa análises (automáticas e opcionalmente “humanas” via JSON) e aplica filtros declarativos sobre um conjunto de análises.

Bibliotecas compartilhadas:

| Pacote | Conteúdo |
|--------|----------|
| `@veredict/utils` | Validação de schema (Zod), máscaras (`applyMask`, `cpf_mask`), helpers |
| `@veredict/core` | Contratos `DataSource`, `DataAnalysis`, `Analysis`, `AnalysisSet`, `FilterDefinition` |
| `@veredict/io` | Leitura/escrita JSON, criação de tabelas e inserts em SQLite (`better-sqlite3`) |

## Requisitos

- Node.js (versão suportada pelo Nx e pelas dependências do projeto)
- `better-sqlite3` compila extensão nativa; no Windows é necessário ambiente de build (por exemplo [windows-build-tools](https://github.com/nodejs/node-gyp#on-windows) ou Visual Studio Build Tools)

## Instalação

```bash
pnpm install
```

ou `npm install`.

Se ao correr o gerador aparecer **Could not locate the bindings file** para `better_sqlite3.node`, o addon nativo não foi compilado ou não está visível no layout do gestor de pacotes. Tenta:

```bash
pnpm rebuild better-sqlite3
```

ou:

```bash
npm run rebuild:native
```

Confirma com:

```bash
node -e "require('better-sqlite3'); console.log('ok')"
```

## Scripts

| Comando | Descrição |
|---------|-----------|
| `npm run build` | Compila todos os projetos (`nx run-many -t build --all`) |
| `npm test` | Executa testes Jest em todos os projetos |
| `npm run rebuild:native` | Recompila o addon nativo `better-sqlite3` (útil após erro de bindings) |

Tarefas por projeto:

```bash
npx nx build dataset-generator
npx nx build analysis-engine
npx nx test veredict-utils
```

Grafo de dependências:

```bash
npx nx graph
```

Se algum projeto não aparecer em `npx nx show projects`, limpe o cache: `npx nx reset`.

## Dataset generator

Compilação:

```bash
npx nx run dataset-generator:build
```

Execução (após o build, o ponto de entrada costuma ser `dist/apps/dataset-generator/main.js`):

```bash
node dist/apps/dataset-generator/main.js generate --schema ./schema.json --db ./out.db --rows 100
```

Opções:

- `--schema` — caminho do JSON de schema
- `--db` ou `--output` — caminho do ficheiro SQLite de saída
- `--rows` — número de linhas (predefinição: `100`)
- `--seed` — semente opcional para o Faker (reprodutibilidade)
- `--create-tables` — cria tabelas **stub** para cada `foreignKey` referenciado (ex.: `users`, `products`) com `CREATE TABLE IF NOT EXISTS` antes da tabela principal; durante o insert desliga `PRAGMA foreign_keys` para aceitar `user_id` / `product_id` sintéticos sem linhas reais nas tabelas referenciadas

O ficheiro JSON pode ser **um único objeto** ou um **array de objetos** (várias tabelas no mesmo ficheiro). Cada objeto tem `table` e `fields`.

```json
[
  { "table": "users", "fields": { "id": { "type": "integer", "primaryKey": true, "autoIncrement": true }, "name": { "type": "string" } } },
  { "table": "purchases", "fields": { "id": { "type": "integer", "primaryKey": true, "autoIncrement": true }, "user_id": { "type": "integer", "foreignKey": "users.id" } } }
]
```

### Exemplo de schema JSON

```json
{
  "table": "cpf_data",
  "fields": {
    "cpf": { "type": "string", "unique": true, "mask": "cpf_mask" },
    "nome": { "type": "string" },
    "idade": { "type": "number", "min": 18, "max": 90 },
    "pendencia": { "type": "boolean" },
    "status": {
      "type": "enum",
      "enumValues": ["APPROVED", "REJECTED", "PENDING"]
    }
  }
}
```

Tipos suportados: `string`, `number`, `integer`, `decimal`, `boolean`, `date`, `enum`.

Campos opcionais comuns: `unique`, `min`/`max` (em `number`, `integer`, `decimal`), `enumValues` (enum), `mask` (nome de handler em `@veredict/utils`).

Campos só em `integer`:

- `primaryKey` / `autoIncrement` — definem uma coluna `INTEGER PRIMARY KEY AUTOINCREMENT` (no máximo uma combinação `primaryKey` + `autoIncrement` por tabela). Nesse caso **não** é criada a coluna auxiliar `_id`; o `id` autoincrementado é preenchido pelo SQLite e **não** entra nos `INSERT` gerados.
- `foreignKey` — string `"tabela.coluna"` (ex.: `"users.id"`); o DDL inclui `REFERENCES "tabela"("coluna")`. Os valores gerados são inteiros aleatórios (não há migração das tabelas referenciadas).

`decimal` mapeia para `REAL` no SQLite; `integer` para `INTEGER`; `number` para `REAL`.

## Analysis engine

Compilação:

```bash
npx nx run analysis-engine:build
```

### Comando `analyze`

Gera um JSON com resultados por análise, indexados pelo `_id` da linha na base de dados.

```bash
node dist/apps/analysis-engine/main.js analyze --db ./out.db --table cpf_data --export ./analyses.json
```

Análises incluídas por defeito:

- `cpf_review` — `APPROVED` se o CPF tiver 11 dígitos após remover caracteres não numéricos; caso contrário `REJECTED`
- `fraud_score` — `HIGH` se `pendencia` for verdadeira; senão `LOW`

Análise “humana” opcional (ficheiro JSON com decisões por `_id`):

```bash
node dist/apps/analysis-engine/main.js analyze --db ./out.db --table cpf_data --export ./analyses.json --human ./human.json --human-analysis human_review
```

Formato esperado de `human.json` (exemplo): cada chave é o `_id` em string; o valor é um objeto com o nome da análise e o outcome.

```json
{
  "1": { "human_review": "APPROVED" },
  "2": { "human_review": "PENDING" }
}
```

O nome da análise corresponde a `--human-analysis` (predefinição: `human_review`).

### Formato de `analyses.json`

Objeto cujo cada chave é o **nome da análise** e cujo valor é um mapa `_id` → outcome (string):

```json
{
  "cpf_review": { "1": "APPROVED", "2": "REJECTED" },
  "fraud_score": { "1": "LOW", "2": "HIGH" }
}
```

### Comando `filter`

Aplica um `FilterDefinition` sobre um `DataSource` e grava as linhas que passam o filtro.

```bash
node dist/apps/analysis-engine/main.js filter --db ./out.db --table cpf_data --analysis ./analyses.json --filter ./filter.json --export ./filtered.json
```

Exemplo de `filter.json`:

```json
{
  "conditions": [
    { "analysis": "cpf_review", "operator": "EQUALS", "value": "APPROVED" },
    { "analysis": "fraud_score", "operator": "IN", "value": ["LOW", "MEDIUM"] }
  ],
  "logic": "AND"
}
```

Operadores: `EQUALS`, `IN`. Lógica entre condições: `AND` ou `OR`. Para `IN`, `value` deve ser um array de strings.

## Fluxo completo (referência)

```text
schema JSON → dataset-generator → SQLite
       → SqliteDataSource → análises → analyses.json
       → DataSourceFilter(filter.json) → filtered.json
```

## Licença

MIT
