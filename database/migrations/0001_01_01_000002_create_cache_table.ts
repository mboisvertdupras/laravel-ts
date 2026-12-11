import { defineMigration } from "@tamarak/laravel-ts-db";

export const migration = defineMigration({
  id: "0001_01_01_000002_create_cache_table",
  async up(ctx) {
    await ctx.exec(`
      CREATE TABLE IF NOT EXISTS laravel_cache (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL,
        expiration INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS laravel_cache_locks (
        key TEXT PRIMARY KEY,
        owner TEXT NOT NULL,
        expiration INTEGER NOT NULL
      );
    `);
  },
});
