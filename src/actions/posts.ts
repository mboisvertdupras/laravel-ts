import { eq } from "drizzle-orm";
import type { AppContext } from "../app";
import { PostPublished } from "../events/posts";
import { ProcessPost } from "../jobs/process-post";
import { PostPublishedMail } from "../mail/post-published";
import { posts, type Post } from "../models/post";

export async function publishPost(ctx: AppContext, post: Post, authorEmail: string): Promise<void> {
  const now = ctx.clock.now();
  await ctx.db
    .update(posts)
    .set({ publishedAt: now, updatedAt: now })
    .where(eq(posts.id, post.id));

  await ctx.events.dispatchAfterCommit(PostPublished, { postId: post.id });
  await ctx.queue.dispatch(ProcessPost, { postId: post.id, title: post.title });
  await ctx.mail.queue(PostPublishedMail, { email: authorEmail, title: post.title });
}
