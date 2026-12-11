import { allowIf, definePolicy } from "@tamarak/laravel-ts-core";
import { defineFactory, sqliteTimestamps } from "@tamarak/laravel-ts-db";
import { relations } from "drizzle-orm";
import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";
import { users, type SafeUser } from "./user";

export const posts = sqliteTable("posts", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  userId: integer("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  subtitle: text("subtitle"),
  body: text("body").notNull(),
  votes: integer("votes").notNull().default(0),
  publishedAt: integer("published_at", { mode: "timestamp_ms" }),
  ...sqliteTimestamps(),
});

export type Post = typeof posts.$inferSelect;

export const postsRelations = relations(posts, ({ one }) => ({
  user: one(users, { fields: [posts.userId], references: [users.id] }),
}));

export const PostPolicy = {
  update: definePolicy<SafeUser, Post>((user, post) => allowIf(user.id === post.userId)),
  delete: definePolicy<SafeUser, Post>((user, post) => allowIf(user.id === post.userId)),
};

export const PostFactory = defineFactory<typeof posts, typeof posts.$inferInsert, Post>(posts, (seq, clock) => {
  const now = clock.now();
  return {
    userId: 1,
    title: `Post Title ${seq}`,
    subtitle: null,
    body: `Body for post ${seq}`,
    votes: 0,
    publishedAt: null,
    createdAt: now,
    updatedAt: now,
  };
}).state("published", (_seq, clock) => ({
  publishedAt: clock.now(),
}));
