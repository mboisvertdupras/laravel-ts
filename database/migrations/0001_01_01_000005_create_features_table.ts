import { defineMigration } from "@tamarak/laravel-ts-db";

export const migration = defineMigration({
  id: "0001_01_01_000005_create_features_table",
  async up(ctx) {
    await ctx.exec(`
      CREATE TABLE IF NOT EXISTS laravel_features (
        name TEXT NOT NULL,
        scope TEXT NOT NULL,
        value TEXT NOT NULL,
        updated_at INTEGER NOT NULL
      );
    `);
  },
});
