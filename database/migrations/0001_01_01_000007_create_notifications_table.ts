import { defineMigration } from "@tamarak/laravel-ts-db";

export const migration = defineMigration({
  id: "0001_01_01_000007_create_notifications_table",
  async up(ctx) {
    await ctx.exec(`
      CREATE TABLE IF NOT EXISTS laravel_notifications (
        id TEXT PRIMARY KEY,
        notifiable_type TEXT NOT NULL,
        notifiable_id TEXT NOT NULL,
        type TEXT NOT NULL,
        data TEXT NOT NULL,
        read_at INTEGER,
        created_at INTEGER NOT NULL
      );
    `);
  },
});
