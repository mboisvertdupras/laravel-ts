import { abort, minutes } from "@tamarak/laravel-ts-core";
import { json } from "@tamarak/laravel-ts-http";
import { eq } from "drizzle-orm";
import type { RequestContext } from "../../app";
import { users } from "../../models/user";
import { VerifyEmailNotification } from "../../notifications/post-published";

export async function sendVerification(ctx: RequestContext) {
  const user = ctx.auth.userOrFail();
  const verificationUrl = await ctx.signedUrl(
    ctx.route("verification.verify", { id: user.id }),
    { expiresIn: minutes(60) },
  );

  await ctx.notifications.send(
    { id: user.id, email: user.email, type: "user" },
    VerifyEmailNotification,
    { verificationUrl },
  );

  return json({ sent: true, expiresInMinutes: 60 });
}

export async function verifyEmail(ctx: RequestContext) {
  const valid = await ctx.verifySignedUrl();
  if (!valid) {
    abort(403, "Invalid or expired verification link.");
  }

  const numericId = Number(ctx.params.id);
  const now = ctx.clock.now();
  if (Number.isInteger(numericId)) {
    await ctx.db
      .update(users)
      .set({ emailVerifiedAt: now, updatedAt: now })
      .where(eq(users.id, numericId));
  }

  return json({
    verified: true,
    userId: ctx.params.id ?? null,
    checkedAt: now.toISOString(),
  });
}
