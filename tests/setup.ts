import { createBunRuntime, runBunSqliteMigrations } from "@tamarak/laravel-ts-runtime-bun";
import { createTestApp } from "@tamarak/laravel-ts-testing";
import { migrations } from "../database/migrations";
import { appConfig } from "../src/app";
import { schema } from "../src/models/schema";

export async function createStarterTestApp(options: { enforceCsrf?: boolean; initialTime?: Date } = {}) {
  const { sqlite, adapter } = createBunRuntime({
    schema,
    sqliteFilename: ":memory:",
    env: {
      APP_NAME: "Laravel TS Test",
      APP_KEY: "test-key-must-be-at-least-32-chars!!",
      STRIPE_KEY: "sk_test_12345",
    },
  });

  await runBunSqliteMigrations(sqlite, migrations);

  return createTestApp(appConfig, {
    adapter,
    enforceCsrf: options.enforceCsrf ?? false,
    initialTime: options.initialTime,
    assertHasRow(_db, table, where) {
      const keys = Object.keys(where);
      if (keys.length === 0) return false;
      const clauses: string[] = [];
      const values: (string | number)[] = [];
      for (const k of keys) {
        const v = where[k];
        if (v === null) {
          clauses.push(`${k} IS NULL`);
        } else {
          clauses.push(`${k} = ?`);
          values.push(v as string | number);
        }
      }
      const row = sqlite.query(`SELECT 1 AS found FROM ${table} WHERE ${clauses.join(" AND ")} LIMIT 1`).get(...values);
      return Boolean(row);
    },
    cleanup() {
      sqlite.close();
    },
  });
}
