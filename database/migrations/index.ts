import { defineMigration } from "@tamarak/laravel-ts-db";

export const migrations = [
  defineMigration({
    id: "2026_12_07_000001_create_starter_tables",
    async up(ctx) {
      await ctx.exec(`
        CREATE TABLE IF NOT EXISTS users (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          name TEXT NOT NULL,
          email TEXT NOT NULL UNIQUE,
          password_hash TEXT NOT NULL,
          remember_token TEXT,
          email_verified_at INTEGER,
          created_at INTEGER NOT NULL,
          updated_at INTEGER NOT NULL
        );

        CREATE TABLE IF NOT EXISTS password_reset_tokens (
          email TEXT PRIMARY KEY,
          token_hash TEXT NOT NULL,
          expires_at INTEGER NOT NULL,
          created_at INTEGER NOT NULL
        );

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

        CREATE TABLE IF NOT EXISTS laravel_sessions (
          id TEXT PRIMARY KEY,
          user_id INTEGER,
          ip_address TEXT,
          user_agent TEXT,
          payload TEXT NOT NULL,
          last_activity INTEGER NOT NULL
        );

        CREATE TABLE IF NOT EXISTS laravel_jobs (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          queue TEXT NOT NULL,
          payload TEXT NOT NULL,
          attempts INTEGER NOT NULL DEFAULT 0,
          reserved_at INTEGER,
          available_at INTEGER NOT NULL,
          created_at INTEGER NOT NULL
        );

        CREATE TABLE IF NOT EXISTS laravel_failed_jobs (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          uuid TEXT NOT NULL,
          queue TEXT NOT NULL,
          payload TEXT NOT NULL,
          exception TEXT NOT NULL,
          failed_at INTEGER NOT NULL
        );

        CREATE TABLE IF NOT EXISTS laravel_features (
          name TEXT NOT NULL,
          scope TEXT NOT NULL,
          value TEXT NOT NULL,
          updated_at INTEGER NOT NULL
        );

        CREATE TABLE IF NOT EXISTS laravel_workflows (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          status TEXT NOT NULL,
          state_json TEXT NOT NULL,
          wake_at INTEGER,
          updated_at INTEGER NOT NULL
        );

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
  }),
];
