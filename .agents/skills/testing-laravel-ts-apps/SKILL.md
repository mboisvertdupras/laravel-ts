---
name: testing-laravel-ts-apps
description: Writing fast, parallel in-process feature tests with createTestApp(), FakeClock, and scoped subsystem fakes.
---

# Testing Laravel TS Apps

- Always boot an isolated `createStarterTestApp()` per test and call `await app.close()` in `finally`.
- Never mock Drizzle query chains or mutate global timers (`setSystemTime`); use `app.travel(...)` and `app.freezeTime(...)`.
- Cover each endpoint's unauthenticated (`302`/`401`), unauthorized (`403`/`404`), invalid (`422`/`303`), throttled (`429`), and happy paths.
- Use `app.fakeQueue()`, `app.fakeMail()`, `app.fakeEvents()`, and `app.swap(...)` to assert side effects cleanly in parallel.
- For the full testing guide, read `<docs>/testing.md` in the installed docs (see `writing-laravel-ts-apps` for how to locate `<docs>`).
