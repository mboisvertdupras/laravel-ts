---
name: inertia-frontend
description: Building Inertia v3 + React + TypeScript + Tailwind v4 pages with InferPageProps and Vite Plus.
---

# Inertia v3 & Vite Plus Frontend

- Derive page prop types directly from handlers via `InferPageProps<typeof show>` — never duplicate server DTO types by hand.
- Use `inertia.defer(() => ..., "group")` for slow non-critical props and render skeleton states while `undefined`.
- Use `inertia.optional(() => ...)` for explicitly requested partial-reload props and `inertia.always(value)` for props always sent on partial reloads.
- Configure Vite Plus `devServerUrl` / parsed `manifest.json` and optional `ssr` hook in `inertiaMiddleware(...)`.
- For the full Inertia guide, read `<docs>/inertia.md` in the installed docs (see `writing-laravel-ts-apps` for how to locate `<docs>`).
