import { json, stream, type RouteGroup } from "@tamarak/laravel-ts-http";
import type { RequestContext } from "../app";
import { PostResolver } from "../http/handlers/posts";
import type { Post } from "../models/post";

export function apiRoutes(api: RouteGroup<RequestContext>) {
  api.get("/me", (ctx) => {
    const user = ctx.auth.userOrFail();
    return json({ user });
  }).name("api.me").middleware("auth");

  api.get("/posts/:post", async (ctx) => {
    const post = await ctx.routeModel<Post>(PostResolver, "post");
    return json({ post });
  }).name("api.posts.show");

  api.post("/ping-background", (ctx) => {
    ctx.background(Promise.resolve("tracked"));
    return json({ ok: true, now: ctx.clock.now().toISOString() });
  }).name("api.ping-background");

  api.post("/uploads", async (ctx) => {
    const file = ctx.file("avatar");
    if (!file) {
      return json({ message: "No avatar file uploaded." }, 422);
    }
    const storedPath = await file.store(ctx.storage, "uploads");
    return json({ storedPath, size: file.size, mimeType: file.mimeType });
  }).name("api.uploads");

  api.get("/signed-ping", (ctx) => {
    return json({ signed: true, at: ctx.clock.now().toISOString() });
  })
    .name("api.signed-ping")
    .middleware("signed");

  api.post("/login-attempt", (ctx) => {
    return json({ attempted: true, at: ctx.clock.now().toISOString() });
  })
    .name("api.login-attempt")
    .middleware("throttle:auth", "add-header");

  api.group({ prefix: "/v1", middleware: ["add-header"] }, (v1) => {
    v1.get("/stream", () => {
      async function* chunks() {
        yield "event: ping\n";
        yield "data: hello\n\n";
      }
      return stream(chunks(), { contentType: "text/event-stream; charset=utf-8" });
    }).name("api.v1.stream");

    v1.get("/admin-report", async (ctx) => {
      await ctx.authorizeGate("view-admin-report");
      return json({ report: "secret-metrics" });
    })
      .name("api.v1.admin-report")
      .middleware("auth");
  });
}
