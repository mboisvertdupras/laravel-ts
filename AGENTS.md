# Laravel for TypeScript Application

This is a full-stack, multi-runtime Laravel for TypeScript application (Bun, Cloudflare Workers, Node.js, Deno) with Drizzle ORM, Standard Schema (Zod v4), and an Inertia v3 + React + TypeScript + Tailwind v4 + Vite Plus frontend.

## Project Layout

- `src/app.ts` — Portable `defineApp()` configuration (migrations, auth, routing, middleware, services). Zero runtime-specific imports.
- `src/entrypoints/` — Thin runtime adapters (`bun.ts` for `Bun.serve`, `worker.ts` for Cloudflare Workers `{ fetch, queue, scheduled }`).
- `src/routes/` — Route definitions (`web.ts`, `api.ts`, `channels.ts`).
- `src/http/handlers/` — Resource-oriented request handlers (`index`, `show`, `store`, `update`, `destroy`).
- `src/models/` — Drizzle tables, policies, and factories (`schema.ts`, `user.ts`, `post.ts`).
- `src/services.ts` — Explicit typed `createServices(env, app)` factory (no decorator IoC container).
- `src/actions/` — Flat domain action functions (`publishPost(ctx, post)`).
- `src/events/`, `src/jobs/`, `src/mail/`, `src/notifications/`, `src/workflows/`, `src/features/`, `src/packages/` — Decoupled events, queued jobs, mailables, notifications, durable workflows, feature flags, and packages (`definePackage`).
- `database/migrations/` — Forward-only Drizzle/SQL migrations (no `down()` rollbacks).
- `resources/js/pages/` — Inertia v3 React pages using `InferPageProps<typeof handler>`.
- `tests/` — In-process feature tests (`createTestApp()`).

## Commands

- Run tests: `bun test` (filter by name: `bun test -t "create a post"`)
- Typecheck: `bun run typecheck`
- Guardrails audit (`LTS001`–`LTS007`): `bun run laravel check`
- Route list: `bun run laravel route:list`
- Migrations: `bun run laravel migrate` / `bun run laravel migrate:fresh`
- Queues & Scheduler: `bun run laravel queue:work` / `bun run laravel queue:failed` / `bun run laravel schedule:list` / `bun run laravel schedule:run`
- Packages: `bun run laravel vendor:publish --tag=<tag> [--force]`
- Generators: `bun run laravel make:{model,migration,handler,job,workflow,notification,test}`
- Bundle Worker check: `bun run build:worker`

## Conventions

- Check the installed framework docs first using `.agents/skills/writing-laravel-ts-apps/scripts/docs-path.ts`. Never guess Laravel TS APIs from Laravel PHP, NestJS, AdonisJS, or Hono.
- Keep `src/http/`, `src/actions/`, `src/models/`, `src/jobs/`, `src/workflows/`, `src/notifications/`, `src/features/`, `src/channels/`, `src/packages/`, and `src/app.ts` 100% WinterTC Web-Standard (`LTS007`) — never import `bun:*`, `node:*`, or `cloudflare:*` outside `src/entrypoints/`.
- Always pass `ctx: RequestContext` / `ctx: AppContext` explicitly; read time via `ctx.clock.now()` (`LTS001`), validate bodies via `ctx.validate(defineInput(...))` (`LTS003`, `LTS005`), and keep secrets wrapped in `PasswordHash` / `RememberToken` (`LTS004`).
- Keep tests fast and isolated via `createTestApp()` with per-test `FakeClock` (`app.travel(...)`) and scoped fakes (`app.fakeQueue()`, `app.fakeMail()`, `app.fakeEvents()`, `app.fakeHttp()`, `app.fakeStorage()`, `app.fakeNotifications()`, `app.fakeFeature()`, `app.fakeWorkflows()`, `app.fakeBroadcast()`, `app.fakeProcess()`, `app.fakeSearch()`, `app.fakeSocial()`, `app.fakeLogger()`, `app.fakeTracer()`).

## Skills

Load the relevant skill under `.agents/skills/` when working on these areas:

- `writing-laravel-ts-apps` — Locating version-matched framework docs, app structure, resource handlers, actions, and `LTS001`–`LTS007` portability rules.
- `database-and-models` — Drizzle models, `paginateQuery` mandatory `orderBy`, forward-only migrations, and factories.
- `validation-and-input` — `defineInput`, `defineQuery`, `sometimes()`, `rules.*`, and `Decimal`.
- `auth-and-authorization` — Web sessions, API Bearer tokens, `definePolicy`, rate limiting, and `JsonSafe<T>`.
- `queues-and-workflows` — Queued jobs, durable workflows, events/listeners, and `ctx.background()` (`waitUntil`).
- `testing-laravel-ts-apps` — In-process feature tests, `FakeClock`, subsystem fakes, and Workers portability tests.
- `inertia-frontend` — Inertia v3 deferred/partial/always props, `InferPageProps`, and Vite Plus assets.
- `upgrading-laravel-ts` — Upgrading `@tamarak/laravel-ts` using the bundled `docs/upgrade.md`.
