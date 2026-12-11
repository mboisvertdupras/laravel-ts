import { defineInput, defineQuery, sometimes } from "@tamarak/laravel-ts-core";
import { paginateQuery } from "@tamarak/laravel-ts-db";
import { inertia, json, redirect, type RouteModelResolver } from "@tamarak/laravel-ts-http";
import { count, desc, eq, like } from "drizzle-orm";
import { z } from "zod/v4";
import { publishPost } from "../../actions/posts";
import type { AppDb, RequestContext } from "../../app";
import { ProcessPost } from "../../jobs/process-post";
import { PostPublishedMail } from "../../mail/post-published";
import { posts, PostPolicy, type Post } from "../../models/post";

export const PostResolver: RouteModelResolver<AppDb> = {
  name: "Post",
  async findByKey(db, value) {
    const id = Number(value);
    if (!Number.isInteger(id) || id <= 0) return null;
    const rows = await db.select().from(posts).where(eq(posts.id, id)).limit(1);
    return rows[0] ?? null;
  },
};

export const StorePost = defineInput({
  authorize: "authenticated",
  fills: posts,
  schema: z.object({
    title: z.string().min(1, "The title field is required.").max(255),
    subtitle: z.string().max(255).nullable().optional(),
    body: z.string().min(1, "The body field is required."),
  }),
});

export const PatchPost = defineInput({
  authorize: async (ctx: RequestContext, post: Post) =>
    PostPolicy.update(ctx.auth.userOrFail(), post),
  schema: z.object({
    title: sometimes(z.string().min(1).max(255)),
    subtitle: sometimes(z.string().max(255).nullable()),
    body: sometimes(z.string().min(1)),
  }),
});

export const PostFilters = defineQuery({
  schema: z.object({
    search: z.string().optional(),
    page: z.coerce.number().int().min(1).default(1),
  }),
});

export async function index(ctx: RequestContext) {
  const filters = await ctx.query(PostFilters);
  const whereClause = filters.search ? like(posts.title, `%${filters.search}%`) : undefined;
  const orderBy = [desc(posts.createdAt), desc(posts.id)] as const;

  const result = await paginateQuery({
    page: filters.page,
    perPage: 15,
    orderBy,
    async count() {
      const rows = await ctx.db
        .select({ total: count() })
        .from(posts)
        .where(whereClause);
      return Number(rows[0]?.total ?? 0);
    },
    async fetchRows(limit, offset) {
      return ctx.db
        .select()
        .from(posts)
        .where(whereClause)
        .orderBy(...orderBy)
        .limit(limit)
        .offset(offset);
    },
  });

  return inertia.render("Posts/Index", { posts: result });
}

export async function show(ctx: RequestContext) {
  const post = await ctx.routeModel<Post>(PostResolver, "post");
  return inertia.render("Posts/Show", { post });
}

export async function store(ctx: RequestContext) {
  const user = ctx.auth.userOrFail();
  const input = await ctx.validate(StorePost);
  const now = ctx.clock.now();

  const [post] = await ctx.db
    .insert(posts)
    .values({
      userId: user.id,
      title: input.title,
      subtitle: input.subtitle ?? null,
      body: input.body,
      votes: 0,
      publishedAt: null,
      createdAt: now,
      updatedAt: now,
    })
    .returning();

  await ctx.queue.dispatch(ProcessPost, { postId: post!.id, title: post!.title });
  await ctx.mail.queue(PostPublishedMail, { email: user.email, title: post!.title });

  return redirect.to(ctx.route("posts.show", { post: post!.id }));
}

export async function update(ctx: RequestContext) {
  const post = await ctx.routeModel<Post>(PostResolver, "post");
  const patch = await ctx.validate(PatchPost, post);

  const changes: Partial<typeof posts.$inferInsert> = {
    updatedAt: ctx.clock.now(),
  };
  if (patch.title.kind === "value") changes.title = patch.title.value;
  if (patch.subtitle.kind === "value") changes.subtitle = patch.subtitle.value;
  if (patch.subtitle.kind === "null") changes.subtitle = null;
  if (patch.body.kind === "value") changes.body = patch.body.value;

  const [updated] = await ctx.db
    .update(posts)
    .set(changes)
    .where(eq(posts.id, post.id))
    .returning();

  if ((ctx.request.headers.get("accept") ?? "").includes("application/json")) {
    return json({ post: updated! });
  }

  return redirect.to(ctx.route("posts.show", { post: post.id }));
}

export async function publish(ctx: RequestContext) {
  const user = ctx.auth.userOrFail();
  const post = await ctx.routeModel<Post>(PostResolver, "post");
  await ctx.authorize(PostPolicy.update, post);

  await publishPost(ctx, post, user.email);

  return redirect.to(ctx.route("posts.show", { post: post.id }));
}

export async function destroy(ctx: RequestContext) {
  const post = await ctx.routeModel<Post>(PostResolver, "post");
  await ctx.authorize(PostPolicy.delete, post);

  await ctx.db.delete(posts).where(eq(posts.id, post.id));
  return json({ deleted: true, id: post.id });
}
