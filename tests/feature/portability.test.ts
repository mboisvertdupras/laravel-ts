import { Database } from "bun:sqlite";
import { describe, expect, test } from "bun:test";
import { runBunSqliteMigrations } from "@tamarak/laravel-ts-runtime-bun";
import { migrations } from "../../database/migrations";
import worker from "../../src/entrypoints/worker";

/**
 * Minimal in-memory D1Database mock backed by bun:sqlite to verify the Cloudflare Workers
 * runtime adapter end-to-end without requiring Wrangler/workerd network startup.
 */
function createMockD1(sqlite: Database): D1Database {
  function makePrepared(query: string, bindings: unknown[] = []): D1PreparedStatement {
    return {
      bind(...values: unknown[]) {
        return makePrepared(query, values);
      },
      async first<T = Record<string, unknown>>(colName?: string): Promise<T | null> {
        const row = sqlite.query(query).get(...(bindings as any[])) as Record<string, unknown> | null;
        if (!row) return null;
        if (colName) return (row[colName] as T) ?? null;
        return row as T;
      },
      async run<T = Record<string, unknown>>(): Promise<D1Result<T>> {
        const res = sqlite.query(query).run(...(bindings as any[]));
        return {
          results: [] as T[],
          success: true,
          meta: {
            duration: 0,
            size_after: 0,
            rows_read: 0,
            rows_written: res.changes,
            last_row_id: Number(res.lastInsertRowid),
            changed_db: res.changes > 0,
            changes: res.changes,
          },
        };
      },
      async all<T = Record<string, unknown>>(): Promise<D1Result<T>> {
        const rows = sqlite.query(query).all(...(bindings as any[])) as T[];
        return {
          results: rows,
          success: true,
          meta: {
            duration: 0,
            size_after: 0,
            rows_read: rows.length,
            rows_written: 0,
            last_row_id: 0,
            changed_db: false,
            changes: 0,
          },
        };
      },
      async raw<T = unknown[]>(options?: { columnNames?: boolean }): Promise<any> {
        const rows = sqlite.query(query).values(...(bindings as any[]));
        if (options?.columnNames) {
          return [[], ...rows] as unknown as [string[], ...T[]];
        }
        return rows as unknown as T[];
      },
    } as D1PreparedStatement;
  }

  return {
    prepare(query: string) {
      return makePrepared(query);
    },
    async batch<T = unknown>(statements: D1PreparedStatement[]): Promise<D1Result<T>[]> {
      const results: D1Result<T>[] = [];
      for (const stmt of statements) {
        results.push(await stmt.all<T>());
      }
      return results;
    },
    async exec(query: string): Promise<D1ExecResult> {
      sqlite.run(query);
      return { count: 1, duration: 0 };
    },
    withSession() {
      return this as unknown as D1DatabaseSession;
    },
    async dump(): Promise<ArrayBuffer> {
      return new ArrayBuffer(0);
    },
  };
}

describe("Cloudflare Workers Portability", () => {
  test("worker.fetch() executes portable app with D1 and wires ctx.background() -> executionCtx.waitUntil()", async () => {
    const sqlite = new Database(":memory:");
    await runBunSqliteMigrations(sqlite, migrations);

    const waitedPromises: Promise<unknown>[] = [];
    const mockExecutionCtx = {
      waitUntil(promise: Promise<unknown>) {
        waitedPromises.push(promise);
      },
      passThroughOnException() {},
      props: {},
    } as unknown as ExecutionContext;

    const mockEnv = {
      DB: createMockD1(sqlite),
      APP_NAME: "Laravel TS Worker",
      APP_KEY: "worker-test-key-at-least-32-chars!!",
      STRIPE_KEY: "sk_worker_test",
    };

    try {
      // 1. Health endpoint via Worker fetch
      const healthRes = await worker.fetch!(
        new Request("https://example.workers.dev/up") as any,
        mockEnv,
        mockExecutionCtx,
      );
      expect(healthRes.status).toBe(200);
      expect(await healthRes.json()).toEqual({ status: "ok" });

      // 2. Background task wired to executionCtx.waitUntil()
      const bgRes = await worker.fetch!(
        new Request("https://example.workers.dev/api/ping-background", { method: "POST" }) as any,
        mockEnv,
        mockExecutionCtx,
      );
      expect(bgRes.status).toBe(200);
      expect(waitedPromises.length).toBe(1);
      await Promise.all(waitedPromises);

      // 3. D1 Drizzle query via route-model binding (missing post -> 404, existing post -> 200)
      const missingPost = await worker.fetch!(
        new Request("https://example.workers.dev/api/posts/1") as any,
        mockEnv,
        mockExecutionCtx,
      );
      expect(missingPost.status).toBe(404);

      sqlite.run(
        "INSERT INTO users (id, name, email, password_hash, created_at, updated_at) VALUES (1, 'Worker User', 'w@example.com', 'hash', 1000, 1000)",
      );
      sqlite.run(
        "INSERT INTO posts (id, user_id, title, body, votes, created_at, updated_at) VALUES (1, 1, 'Hello from D1', 'Works on Workers!', 0, 1000, 1000)",
      );

      const foundPost = await worker.fetch!(
        new Request("https://example.workers.dev/api/posts/1") as any,
        mockEnv,
        mockExecutionCtx,
      );
      expect(foundPost.status).toBe(200);
      const payload = (await foundPost.json()) as { post: { title: string } };
      expect(payload.post.title).toBe("Hello from D1");
    } finally {
      sqlite.close();
    }
  });
});
