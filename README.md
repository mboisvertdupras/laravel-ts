<p align="center"><a href="https://laravel.com" target="_blank"><img src="https://raw.githubusercontent.com/laravel/art/master/logo-lockup/5%20SVG/2%20CMYK/1%20Full%20Color/laravel-logolockup-cmyk-red.svg" width="400" alt="Laravel Logo"></a></p>

## About Laravel for TypeScript

Starter application for **Laravel for TypeScript** ([`mboisvertdupras/laravel-ts-framework`](https://github.com/mboisvertdupras/laravel-ts-framework)), powered by:

- **WinterTC Web-Standard core** — Runs natively on **Bun**, **Cloudflare Workers**, **Node.js**, and **Deno** with strict `LTS001`–`LTS007` portability guardrails.
- **Drizzle ORM** — Strongly-typed schemas (`src/models/`), forward-only migrations (`database/migrations/`), factories, and seeders.
- **Typed Validation & Policies** — Standard Schema / Zod v4 (`defineInput`, `defineQuery`, `sometimes()`), explicit authorization policies (`definePolicy`), and secret hygiene (`PasswordHash`, `JsonSafe<T>`).
- **Inertia v3 + React 19 + Tailwind v4 + Vite** — Zero-codegen end-to-end typed page props (`InferPageProps<typeof handler>`).
- **Agent-First Documentation & Skills** — `AGENTS.md`, `CLAUDE.md`, offline version-matched docs locator, and 8 `.agents/skills/`.

## Getting Started

```sh
cp .env.example .env
bun install
bun run laravel migrate
bun run dev
```

### Co-developing against a local `laravel-ts-framework` checkout

If you have [`laravel-ts-framework`](https://github.com/mboisvertdupras/laravel-ts-framework) checked out beside this repository (`../laravel-ts-framework`), link it temporarily:

```sh
bun run scripts/use-local-framework.ts ../laravel-ts-framework
bun install

# Restore clean npm version ranges before committing:
bun run scripts/use-local-framework.ts --restore 0.3.1
```

## Verification & Worker Build

```sh
bun run typecheck
bun run check
bun test
bun run laravel route:list
bun run build
bun run build:worker
```

## License

The Laravel for TypeScript starter application is open-sourced software licensed under the [MIT license](./LICENSE.md).
