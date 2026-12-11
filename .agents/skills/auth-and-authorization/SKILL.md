---
name: auth-and-authorization
description: Session auth, stateless API Bearer tokens, definePolicy, rate limiting, and JsonSafe secret hygiene.
---

# Auth & Authorization

- Web routes use AES-256-GCM encrypted cookie sessions + HMAC CSRF (`403` `TokenMismatchError` + `X-CSRF-Error: token-mismatch` on mismatch); unauthenticated requests redirect to named route `login`.
- API routes (`/api/*`) are stateless (zero cookies/sessions) and authenticate via `Authorization: Bearer <token>` issued by `ctx.auth.issueToken(user, { expiresIn })`.
- Authentication never implies authorization: enforce `definePolicy<SafeUser, Model>(...)` via `ctx.authorize(...)` or `defineInput({ authorize })`.
- Protect auth endpoints with `.middleware("throttle:5,1")` or named `rateLimiters`.
- Wrap secrets in `PasswordHash` / `RememberToken` (`LTS004`); never serialize them in `json()` or `inertia.render()`.
- Store emails lowercase and lowercase them in every auth input (`rules.email().toLowerCase()`) so lookups by `users.email` match regardless of the case a user types; do the same for emails from social profiles.
