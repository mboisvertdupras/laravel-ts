---
name: writing-laravel-ts-apps
description: Primary entry skill for building portable, multi-runtime Laravel for TypeScript applications. Locates version-matched bundled docs and enforces LTS001-LTS007 idioms.
---

# Writing Laravel for TypeScript Apps

## 1. Consult Installed Docs First
Run the offline locator script to read the exact Markdown docs bundled with the installed `@tamarak/laravel-ts` package:

```sh
bun run .agents/skills/writing-laravel-ts-apps/scripts/docs-path.ts
```

Start with `<docs>/documentation.md`, then read the matching guide (`routing.md`, `validation.md`, `database.md`, `auth.md`, `inertia.md`, `testing.md`, `runtimes.md`, `upgrade.md`).

## 2. Architecture & Portability Guardrails (`LTS001`–`LTS007`)
- Keep `src/app.ts`, `src/http/`, `src/actions/`, `src/models/`, and `src/jobs/` 100% WinterTC Web-Standard (`LTS007`). Runtime-specific code lives exclusively in `src/entrypoints/`.
- Pass `ctx: RequestContext` / `ctx: AppContext` explicitly; never use `AsyncLocalStorage`, static Facades, or `@Injectable()` decorators.
- Use `ctx.clock.now()` (`LTS001`), never `Date.now()` or zero-arg `new Date()`.
- Keep handlers resource-oriented (`index`, `show`, `store`, `update`, `destroy`) and extract multi-step logic into flat functions under `src/actions/`.
