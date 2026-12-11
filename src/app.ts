import { allowIf, defineApp, defineGate, minutes, sessionAuth, type AppContext as BaseAppContext } from "@tamarak/laravel-ts-core";
import {
  corsMiddleware,
  inertiaMiddleware,
  securityHeadersMiddleware,
  type MiddlewareFn,
  type RequestContext as BaseRequestContext,
} from "@tamarak/laravel-ts-http";
import { defineSchedule } from "@tamarak/laravel-ts-queue";
import { eq } from "drizzle-orm";
import type { BaseSQLiteDatabase } from "drizzle-orm/sqlite-core";
import { migrations } from "../database/migrations";
import { envSchema, type AppEnv } from "./config/env";
import { AiSummaryFeature } from "./features/ai-summary";
import { ProcessPost } from "./jobs/process-post";
import { schema, users } from "./models/schema";
import type { SafeUser } from "./models/user";
import { AuditPackage } from "./packages/audit-package";
import { apiRoutes } from "./routes/api";
import { webRoutes } from "./routes/web";
import { createServices, type AppServices } from "./services";
import { PublishPostWorkflow } from "./workflows/publish-post-workflow";

/**
 * Shared SQLite Drizzle database contract so the exact same app runs on
 * both Bun (`drizzle-orm/bun-sqlite`) and Cloudflare D1 (`drizzle-orm/d1`).
 */
export type AppDb = BaseSQLiteDatabase<"sync" | "async", any, typeof schema>;

export const appConfig = defineApp<
  typeof envSchema,
  typeof schema,
  AppServices,
  { web: typeof webRoutes; api: typeof apiRoutes; health: string },
  AppDb,
  SafeUser
>({
  env: envSchema,
  schema,
  services: createServices,
  auth: sessionAuth({
    table: users,
    async loadUserById(db: AppDb, id) {
      const numericId = Number(id);
      if (!Number.isInteger(numericId)) return null;
      const rows = await db
        .select({ id: users.id, name: users.name, email: users.email })
        .from(users)
        .where(eq(users.id, numericId))
        .limit(1);
      return rows[0] ?? null;
    },
  }),
  routes: {
    web: webRoutes,
    api: apiRoutes,
    health: "/up",
  },
  middleware: {
    aliases: {
      "add-header": (async (ctx, next) => {
        const res = await next();
        if (res instanceof Response) {
          const headers = new Headers(res.headers);
          headers.set("x-custom-middleware", ctx.env.APP_NAME);
          return new Response(res.body, { status: res.status, statusText: res.statusText, headers });
        }
        if (res.kind === "json") {
          return {
            ...res,
            headers: {
              ...res.headers,
              "x-custom-middleware": ctx.env.APP_NAME,
            },
          };
        }
        return res;
      }) satisfies MiddlewareFn<BaseRequestContext<AppEnv, AppDb, AppServices, SafeUser>>,
    },
    web: [
      securityHeadersMiddleware(),
      inertiaMiddleware({
        version: "starter-v1",
        errorPage: "Error",
        share: (ctx) => ({
          name: ctx.env.APP_NAME,
          status: ctx.session.get("status") ?? null,
        }),
      }),
    ],
    api: [
      corsMiddleware({ origins: "*" }),
      securityHeadersMiddleware(),
    ],
  },
  rateLimiters: {
    auth: () => ({ limit: 3, window: minutes(1) }),
  },
  gates: {
    "view-admin-report": defineGate<SafeUser>((user) =>
      allowIf(user.email.endsWith("@admin.laravel.ts"), "Not found", 404),
    ),
  },
  migrations,
  jobs: [ProcessPost],
  listeners: [],
  workflows: [PublishPostWorkflow],
  features: [AiSummaryFeature],
  packages: [AuditPackage],
  schedule: defineSchedule((s) => {
    s.call("prune-expired-reset-tokens", async (ctx) => {
      ctx.logger.info("Scheduled token cleanup checked", { checkedAt: ctx.clock.now().toISOString() });
    })
      .daily()
      .withoutOverlapping(minutes(15))
      .description("Check expired password reset tokens daily");
  }),
});

export type AppContext = BaseAppContext<AppEnv, AppDb, AppServices, SafeUser>;
export type RequestContext = BaseRequestContext<AppEnv, AppDb, AppServices, SafeUser>;
