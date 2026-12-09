---
name: queues-and-workflows
description: Choosing between queued jobs, durable workflows, events/listeners, and ctx.background() across Bun and Cloudflare Workers.
---

# Queues, Events & Background Tasks

- **Queued Jobs (`defineJob`):** Durable, retryable off-request work (`ctx.queue.dispatch`).
- **Events & Listeners (`defineEvent` / `defineListener`):** Decoupled side effects; use `ctx.events.dispatchAfterCommit(...)` after DB writes.
- **In-Process / Post-Response (`ctx.background(...)`):** Non-durable async work automatically drained on shutdown in Bun and wired to `executionCtx.waitUntil(...)` on Cloudflare Workers.
- Pass serializable IDs or plain payloads to jobs — never pass `RequestContext` or database handles.
