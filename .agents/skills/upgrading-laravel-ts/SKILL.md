---
name: upgrading-laravel-ts
description: Upgrades a Laravel for TypeScript application to the latest (or specified) laravel-ts release, reads the installed version's bundled upgrade guide, applies breaking-change migrations, and verifies typecheck, guardrails, tests, and worker bundling.
---

# Upgrading Laravel for TypeScript

Follow these steps in order whenever upgrading `@tamarak/laravel-ts`:

1. **Record the Current Version:** Check the installed `@tamarak/laravel-ts` / workspace package versions in `package.json` and `bun.lock`.
2. **Upgrade Dependencies:** Bump `@tamarak/laravel-ts` and runtime adapter versions (`@tamarak/laravel-ts-runtime-bun`, `@tamarak/laravel-ts-runtime-cloudflare`, `@tamarak/laravel-ts-runtime-node`, `@tamarak/laravel-ts-cli`) and run `bun install`.
3. **Read the Installed Upgrade Guide:** After updating dependencies, run `bun run .agents/skills/writing-laravel-ts-apps/scripts/docs-path.ts` and read `<docs>/upgrade.md` in full.
4. **Apply Applicable Changes in Order:** Work through every version section newer than your starting version from oldest to newest across `src/`, `database/`, `resources/`, `tests/`, and `.agents/skills/`.
5. **Verify the Application:** Run `bun run typecheck`, `bun run laravel check`, `bun test`, `bun run laravel route:list`, and `bun run build:worker`.
6. **Summarize:** Report the version jump, migrated files, and any behavioral/`.env` defaults to review.
