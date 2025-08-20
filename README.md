# FIDC Nest App

Aplicação NestJS para processar extratos e gerar CCBs/FIDC conforme o desafio.

## Requisitos

- Node.js 18+
- Postgres 14+

## Configuração

1. Copie `.env.example` para `.env` e ajuste as variáveis de banco.
2. Suba um Postgres local (opcional):

```bash
docker compose up -d db
```

3. Instale dependências:

```bash
npm install
```

4. Rode migrações:

```bash
npm run migrations:run
```

## Importação do Excel

Você pode importar o Excel via script CLI:

```bash
npm run import:excel -- --file="./data/Desafio FIDC.xlsx" --account=ACC1 --clear=true
```

Ou via API (Swagger em `/api/docs`):

- POST `/api/fidc/import?accountId=ACC1&clear=true` (campo `file` do multipart)

## Processamento

- POST `/api/fidc/process/ACC1?clear=true`

## Consultas

- GET `/api/fidc/output/ACC1`
- GET `/api/fidc/ccbs/ACC1`

## Execução

```bash
npm run start:dev
# http://localhost:3000/api/docs
```
