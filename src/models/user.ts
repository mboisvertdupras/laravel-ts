import { PasswordHash, RememberToken } from "@tamarak/laravel-ts-core";
import { defineFactory, sqliteTimestamps } from "@tamarak/laravel-ts-db";
import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const users = sqliteTable("users", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  rememberToken: text("remember_token"),
  emailVerifiedAt: integer("email_verified_at", { mode: "timestamp_ms" }),
  ...sqliteTimestamps(),
});

export const passwordResetTokens = sqliteTable("password_reset_tokens", {
  email: text("email").primaryKey(),
  tokenHash: text("token_hash").notNull(),
  expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
});

export type UserRow = typeof users.$inferSelect;

export interface SafeUser {
  readonly id: number;
  readonly name: string;
  readonly email: string;
}

export interface AuthenticatedUser extends SafeUser {
  readonly passwordHash: PasswordHash;
  readonly rememberToken: RememberToken | null;
}

export function toAuthenticatedUser(row: UserRow): AuthenticatedUser {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    passwordHash: new PasswordHash(row.passwordHash),
    rememberToken: row.rememberToken ? new RememberToken(row.rememberToken) : null,
  };
}

export const UserFactory = defineFactory<typeof users, typeof users.$inferInsert, UserRow>(users, (seq, clock) => {
  const now = clock.now();
  return {
    name: `User ${seq}`,
    email: `user${seq}@example.com`,
    passwordHash: "pbkdf2_sha256$100000$stub$stub",
    rememberToken: "secret-remember-token",
    emailVerifiedAt: null,
    createdAt: now,
    updatedAt: now,
  };
});
