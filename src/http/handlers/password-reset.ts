import {
  ValidationError,
  addDuration,
  defineInput,
  hmacSign,
  minutes,
  randomHex,
  rules,
} from "@tamarak/laravel-ts-core";
import { json } from "@tamarak/laravel-ts-http";
import { eq } from "drizzle-orm";
import { z } from "zod/v4";
import type { RequestContext } from "../../app";
import { passwordResetTokens, users } from "../../models/user";
import { ResetPasswordNotification } from "../../notifications/post-published";

export const ForgotPasswordInput = defineInput({
  authorize: "anyone",
  schema: z.object({
    email: rules.email().toLowerCase(),
  }),
});

export const ResetPasswordInput = defineInput({
  authorize: "anyone",
  schema: z.object({
    email: rules.email().toLowerCase(),
    token: z.string().min(1, "The token field is required."),
    password: z.string().min(8, "The password must be at least 8 characters."),
  }),
});

export async function forgotPassword(ctx: RequestContext) {
  const input = await ctx.validate(ForgotPasswordInput);
  const userRows = await ctx.db
    .select({ id: users.id, email: users.email })
    .from(users)
    .where(eq(users.email, input.email))
    .limit(1);

  const user = userRows[0];
  if (!user) {
    return json({ status: "If that email exists, a reset link has been sent." });
  }

  const rawToken = randomHex(24);
  const tokenHash = await hmacSign(ctx.appKey, rawToken, "password-reset");
  const now = ctx.clock.now();
  const expiresAt = addDuration(now, minutes(60));

  await ctx.db.delete(passwordResetTokens).where(eq(passwordResetTokens.email, user.email));
  await ctx.db.insert(passwordResetTokens).values({
    email: user.email,
    tokenHash,
    expiresAt,
    createdAt: now,
  });

  await ctx.notifications.send(
    { id: user.id, email: user.email, type: "user" },
    ResetPasswordNotification,
    { token: rawToken, email: user.email },
  );

  return json({ status: "Reset notification sent." });
}

export async function resetPassword(ctx: RequestContext) {
  const input = await ctx.validate(ResetPasswordInput);
  const rows = await ctx.db
    .select()
    .from(passwordResetTokens)
    .where(eq(passwordResetTokens.email, input.email))
    .limit(1);

  const tokenRecord = rows[0];
  if (!tokenRecord) {
    throw new ValidationError({ token: ["This password reset token is invalid."] });
  }

  const now = ctx.clock.now();
  if (now.getTime() > tokenRecord.expiresAt.getTime()) {
    await ctx.db.delete(passwordResetTokens).where(eq(passwordResetTokens.email, input.email));
    throw new ValidationError({ token: ["This password reset token has expired."] });
  }

  const expectedHash = await hmacSign(ctx.appKey, input.token, "password-reset");
  if (expectedHash !== tokenRecord.tokenHash) {
    throw new ValidationError({ token: ["This password reset token is invalid."] });
  }

  const newPasswordHash = await ctx.hasher.hash(input.password);
  await ctx.db
    .update(users)
    .set({ passwordHash: newPasswordHash, updatedAt: now })
    .where(eq(users.email, input.email));
  await ctx.db.delete(passwordResetTokens).where(eq(passwordResetTokens.email, input.email));

  return json({ status: "Password has been reset." });
}
