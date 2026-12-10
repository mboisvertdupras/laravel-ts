---
name: validation-and-input
description: Typed request body validation (defineInput), query validation (defineQuery), tri-state sometimes(), and Standard Schema / Zod v4 rules.
---

# Validation & Input

- Never call `request.json()`, `request.formData()`, or `url.searchParams` directly in handlers (`LTS003`).
- Use `defineInput({ authorize, schema, fills? })` for request bodies — `authorize` is mandatory at the TypeScript type level (`LTS005`).
- Use `defineQuery({ schema })` for query strings (strictly separated from body input, lenient defaults).
- Use `sometimes(innerSchema)` for `PATCH` updates to distinguish `missing`, `null`, and `value`. A submitted `null` clears the field only when the inner schema accepts it, as in `sometimes(z.string().nullable())`. With a non-nullable inner schema such as `sometimes(z.string())`, `null` is a validation error.
- Prefer `rules.requiredString()`, `rules.isoDate()`, `rules.rfc3339()`, `rules.decimal()`, and `rules.confirmed()` for exact Laravel semantics.
