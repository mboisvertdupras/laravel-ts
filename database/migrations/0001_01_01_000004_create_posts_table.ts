import { defineMigration } from "@tamarak/laravel-ts-db";

export const migration = defineMigration({
  id: "0001_01_01_000004_create_posts_table",
  async up(ctx) {
    await ctx.exec(`
      CREATE TABLE IF NOT EXISTS posts (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        title TEXT NOT NULL,
        subtitle TEXT,
        body TEXT NOT NULL,
        votes INTEGER NOT NULL DEFAULT 0,
        published_at INTEGER,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      );
    `);
  },
});
