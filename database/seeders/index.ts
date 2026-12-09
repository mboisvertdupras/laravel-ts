import { eq } from "drizzle-orm";
import type { AppContext } from "../../src/app";
import { posts } from "../../src/models/post";
import { users } from "../../src/models/user";

export async function seedStarterDatabase(ctx: AppContext): Promise<void> {
  const existing = await ctx.db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.email, "demo@laravel.ts"))
    .limit(1);

  if (existing.length > 0) return;

  const now = ctx.clock.now();
  const passwordHash = await ctx.hasher.hash("password123");
  const [user] = await ctx.db
    .insert(users)
    .values({
      name: "Demo User",
      email: "demo@laravel.ts",
      passwordHash,
      rememberToken: null,
      createdAt: now,
      updatedAt: now,
    })
    .returning();

  await ctx.db.insert(posts).values({
    userId: user!.id,
    title: "Welcome to Laravel TS",
    subtitle: "Multi-Runtime TypeScript",
    body: "Seeded via laravel db:seed.",
    votes: 1,
    publishedAt: now,
    createdAt: now,
    updatedAt: now,
  });
}
