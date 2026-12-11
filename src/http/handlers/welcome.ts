import { inertia } from "@tamarak/laravel-ts-http";
import type { RequestContext } from "../../app";

export async function show(ctx: RequestContext) {
  return inertia.render("Welcome", {
    appName: ctx.env.APP_NAME,
  });
}
