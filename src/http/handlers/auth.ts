import { ValidationError, defineInput, rules } from "@tamarak/laravel-ts-core";
import { inertia, redirect } from "@tamarak/laravel-ts-http";
import { eq } from "drizzle-orm";
import { z } from "zod/v4";
import type { RequestContext } from "../../app";
import { users } from "../../models/user";

export const LoginInput = defineInput({
  authorize: "anyone",
  schema: z.object({
    email: rules.email().toLowerCase(),
    password: z.string().min(1, "The password field is required."),
  }),
});

export async function showLogin(_ctx: RequestContext) {
  return inertia.render("Auth/Login", {});
}

export async function login(ctx: RequestContext) {
  const input = await ctx.validate(LoginInput);
  const rows = await ctx.db
    .select()
    .from(users)
    .where(eq(users.email, input.email))
    .limit(1);

  const user = rows[0];
  if (!user || !(await ctx.hasher.verify(input.password, user.passwordHash))) {
    throw new ValidationError({ email: ["These credentials do not match our records."] });
  }

  ctx.session.regenerate();
  ctx.auth.login({ id: user.id, name: user.name, email: user.email });
  return redirect.to(ctx.route("home"));
}

export async function logout(ctx: RequestContext) {
  ctx.auth.logout();
  ctx.session.invalidate();
  return redirect.to(ctx.route("login"));
}
