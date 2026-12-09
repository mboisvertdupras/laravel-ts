import { defineFeature, definePackage } from "@laravel-ts/core";
import { json } from "@laravel-ts/http";
import type { RequestContext } from "../app";

export const AuditTrailFeature = defineFeature({
  name: "audit-trail",
  resolve: () => true,
});

export const AuditPackage = definePackage({
  name: "laravel-ts/audit-demo",
  version: "1.0.0",
  features: [AuditTrailFeature],
  routes: {
    api(api) {
      api.get("/audit/ping", (ctx: RequestContext) => {
        return json({
          package: "laravel-ts/audit-demo",
          ok: true,
          at: ctx.clock.now().toISOString(),
        });
      }).name("audit.ping");
    },
  },
  publishables: [
    {
      tag: "audit-config",
      to: "config/audit.ts",
      content: `export const auditConfig = {
  enabled: true,
  retentionDays: 90,
} as const;
`,
    },
  ],
  boot(app) {
    app.logger.info("AuditPackage booted", { package: "laravel-ts/audit-demo" });
  },
});
