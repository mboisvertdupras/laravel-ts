---
name: database-and-models
description: Drizzle ORM models, deterministic pagination, forward-only migrations, and factories in Laravel for TypeScript.
---

# Database & Models (Drizzle ORM)

- Define Drizzle tables in `src/models/<domain>.ts` alongside their `Policy` and `Factory` and re-export them from `src/models/schema.ts` with `...laravelSqliteTables()`.
- Never rely on silent lazy loading; load related records explicitly.
- Always paginate with `paginateQuery({ page, perPage, orderBy, count, fetchRows })` including a unique tie-breaker (`desc(table.id)`).
- Write forward-only migrations via `defineMigration({ id, up, transactional? })` (no `down()`).
- Never store monetary amounts in `real` or `doublePrecision` columns (`LTS006`); use `Decimal` or integer minor units.
