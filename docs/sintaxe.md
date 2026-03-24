# Manual de Uso da Sintaxe `.veredict`

## 1) O que e para que serve
O `.veredict` descreve regras de analise de dados de forma declarativa.  
Ele separa **logica de analise** da **configuracao de conexao**.

- `.veredict`: define consultas/entrada, schema, regras e mapeamento de saida.
- `.env.veredict`: define como conectar na fonte de dados.

## 2) `.veredict` nao e SQL-only
Mesmo que muitos exemplos usem SQL, o `.veredict` **nao esta preso a SQL**.  
A DSL pode trabalhar com diferentes tipos de datasource (ex.: `sqlite`, `postgres`, `rest`, `csv`, `json`), desde que exista um adaptador para esse tipo.

Em outras palavras: SQL e apenas uma opcao de entrada.

## 3) Papel do `.env.veredict`
O `.env.veredict` guarda os detalhes de conexao por perfil (`datasource: <nome>`), por exemplo:

```text
datasource: cpf_data
  type: sqlite
  path: ./award-gateway.db

datasource: api_clientes
  type: rest
  url: https://api.exemplo.com/clientes
  method: GET
```

### Regra pratica
- Use o `.env.veredict` para credenciais, caminho de arquivo, URL, headers e parametros de conexao.
- Use o `.veredict` para a regra de negocio.

## 4) Blocos principais do `.veredict`

### 4.1 `datasource: <perfil>`
Define o bloco de entrada da analise e referencia um perfil de conexao.

Campos comuns:
- `type`: tipo da fonte (`sqlite`, `postgres`, `rest`, `csv`, `json`, ...)
- `query`: texto da consulta/entrada (quando aplicavel)
- `schema`: colunas esperadas e tipos

Exemplo:
```text
datasource: cpf_data
  type: sqlite
  query: SELECT input ->> '$.cpf', count(*) FROM Purchase GROUP BY input ->> '$.cpf';
  schema:
    input ->> '$.cpf': string
    count(*): number
```

### 4.2 `schema:`
Mapeia campos para tipos. Ajuda a validar e interpretar os valores.

Tipos comuns:
- `string`
- `number`
- `boolean`

### 4.3 Blocos de analise: `each`, `all`, `eachOne.<perfil>`
- `each.<perfil>: NomeAnalise`  
  Executa por linha da fonte.
- `all.<perfil>: NomeAnalise`  
  Executa de forma agregada (conjunto inteiro).
- `eachOne.<perfil>: NomeAnalise`  
  Variante por linha com comportamento especifico do tipo `eachOne`.

Exemplo:
```text
each.cpf_data: CpfsEmAnalises
  'count(*)' GT 10
```

### 4.4 `result:`
Define os rótulos finais de saida por analise:
- `true`: nome do outcome verdadeiro
- `false`: nome do outcome falso
- `key` (opcional): campo que sera usado como chave de saida

Exemplo:
```text
result:
  CpfsEmAnalises:
    true: suspect
    false: approved
    key: input ->> '$.cpf'
```

Voce pode ter um unico `result:` com tudo, ou mais de um bloco `result:` (merge), sem duplicar a mesma analise.

## 5) Referencias entre analises (`${...}`)
A query de um datasource pode usar resultados de analises anteriores:

- `${Analise}` -> usa resultado `true` por padrao
- `${Analise.true}` -> explicito para ramo verdadeiro
- `${Analise.false}` -> explicito para ramo falso

Exemplo:
```text
datasource: ids_to_process
  type: sqlite
  query: SELECT id FROM Purchase WHERE input ->> '$.cpf' NOT IN (${CpfsEmAnalises});
```

### Regra de ordem
A analise referenciada precisa aparecer **antes** no arquivo (ordem global por declaracao).

## 6) Exemplo completo (baseado em `cpfs_em_analises.veredict`)
```text
datasource: cpf_data
  type: sqlite
  query: select
          input ->> '$.cpf',
          sum(amount),
          count(*),
          group_concat(i.name)
        from
          Purchase p
        JOIN Integration i on
          i.id = p.integrationId
        where
          purchaseStatusId = 9
          and isFraud = 0
          and (input ->> '$.realm' != 'incentivavw'
            or input ->> '$.realm' IS NULL)
        group by
          input ->> '$.cpf';
  schema:
    input ->> '$.cpf': string
    sum(amount): number
    count(*): number
    group_concat(i.name): string

each.cpf_data: CpfsEmAnalises
  'count(*)' GT 10
  'group_concat(i.name)' SPLIT ','
  {1} MAX_REPEAT GT 0.2

datasource: ids_to_process
  type: sqlite
  query: select id
         from Purchase
         where purchaseStatusId = 9
           and isFraud = 0
           and (input ->> '$.realm' != 'incentivavw' or input ->> '$.realm' IS NULL)
           and input ->> '$.cpf' NOT IN (${CpfsEmAnalises});
  schema:
    id: number

each.ids_to_process: IdsToProcess
  id NEQ 0

result:
  IdsToProcess:
    true: IDs
    false: Ids_to_ignore
    key: id
  CpfsEmAnalises:
    true: suspect
    false: approved
    key: input ->> '$.cpf'
```

## 7) Saida JSON esperada (resumo)
A exportacao inclui:
- `causes`: motivos mapeados para lista de chaves
- chaves de outcome (`true`/`false`) conforme nomes definidos em `result:`

Exemplo de keys de saida:
- `suspect`
- `approved`
- `IDs`
- `Ids_to_ignore`
- `causes`

## 8) Erros comuns
- Referenciar `${Analise}` antes da analise existir no arquivo.
- Esquecer `schema` com campos usados nas regras.
- Duplicar o mapeamento da mesma analise em blocos `result:`.
- Usar no `.veredict` detalhes de conexao que deveriam estar no `.env.veredict`.

## 9) Checklist rapido
- O perfil em `datasource: <perfil>` existe no `.env.veredict`?
- A ordem das analises respeita dependencias de `${...}`?
- `result:` tem `true` e `false` para cada analise mapeada?
- O `key` aponta para uma coluna realmente presente no resultado?
- Os nomes de outcome no JSON final estao como esperado?
