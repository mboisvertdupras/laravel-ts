import { defineMigration } from "@tamarak/laravel-ts-db";

export const migration = defineMigration({
  id: "0001_01_01_000006_create_workflows_table",
  async up(ctx) {
    await ctx.exec(`
      CREATE TABLE IF NOT EXISTS laravel_workflows (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        status TEXT NOT NULL,
        state_json TEXT NOT NULL,
        wake_at INTEGER,
        updated_at INTEGER NOT NULL
      );
    `);
  },
});
