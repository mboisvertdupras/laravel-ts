import { describe, expect, test } from "bun:test";
import {
  FailoverMailTransport,
  MemoryCacheStore,
  OtlpHttpTracer,
  ResendMailTransport,
  SendQueuedMailableJob,
  TransportMailBus,
  defineMailable,
  minutes,
  seconds,
} from "@tamarak/laravel-ts-core";
import { HeadManager, view } from "@tamarak/laravel-ts-http";
import { DatabaseQueueDriver } from "@tamarak/laravel-ts-queue";
import { createStarterTestApp } from "../setup";

describe("Production Hardening Integration", () => {
  test("ResendMailTransport, FailoverMailTransport, queued MailBus & OtlpHttpTracer work over FakeHttp", async () => {
    const app = await createStarterTestApp();
    try {
      const fakeHttp = app.fakeHttp();
      const failingWebhook = {
        name: "primary-down",
        async send() {
          throw new Error("Primary relay down");
        },
      };

      fakeHttp.stub("https://api.resend.com/emails", {
        status: 200,
        body: { id: "re_12345" },
      });
      fakeHttp.stub("https://otel.example.com/v1/traces", {
        status: 200,
        body: {},
      });

      const resend = new ResendMailTransport(fakeHttp.asClient(), "re_test_key", "app@laravel.ts");
      const failover = new FailoverMailTransport([failingWebhook, resend]);

      let queueRef!: DatabaseQueueDriver;
      const mailBus = new TransportMailBus(failover, () => queueRef);
      app.booted.mail = mailBus;
      queueRef = new DatabaseQueueDriver({
        db: app.db,
        clock: app.clock,
        jobs: [SendQueuedMailableJob],
        getContext: () => app.booted.createAppContext(),
      });
      app.booted.queue = queueRef;

      const WelcomeMail = defineMailable<{ email: string }>({
        name: "WelcomeMail",
        build: (p) => ({
          to: [p.email],
          subject: "Hello Production",
          html: "<p>Welcome!</p>",
        }),
      });

      await mailBus.queue(WelcomeMail, { email: "user@example.com" });
      expect(await queueRef.pendingCount("mail")).toBe(1);
      expect(await queueRef.workOnce("mail")).toBe(true);
      fakeHttp.assertSent(
        (r) =>
          r.url === "https://api.resend.com/emails" &&
          r.headers.authorization === "Bearer re_test_key" &&
          r.json<{ subject: string }>()?.subject === "Hello Production",
      );

      // OtlpHttpTracer exports OTLP/HTTP resourceSpans JSON
      const tracer = new OtlpHttpTracer({
        endpoint: "https://otel.example.com/v1/traces",
        http: fakeHttp.asClient(),
        clock: app.clock,
        serviceName: "starter-prod",
        batchSize: 10,
      });
      app.booted.tracer = tracer;
      await app.get("/up");
      expect(await tracer.flush()).toBe(1);
      fakeHttp.assertSent(
        (r) =>
          r.url === "https://otel.example.com/v1/traces" &&
          Array.isArray(r.json<{ resourceSpans: unknown[] }>()?.resourceSpans),
      );
    } finally {
      await app.close();
    }
  });

  test("starter CORS preflight, security headers, multipart upload, signed middleware & shared cache throttling", async () => {
    const app = await createStarterTestApp();
    try {
      const storage = app.fakeStorage();

      // CORS preflight on /api/uploads
      const preflight = await app.request("OPTIONS", "/api/uploads", undefined, {
        origin: "https://frontend.example.com",
      });
      preflight.assertStatus(204).assertHeader("access-control-allow-origin", "*");

      // Multipart File Upload via HTTP kernel directly (FormData body)
      const form = new FormData();
      form.set("avatar", new File(["AVATAR_BYTES"], "pic.webp", { type: "image/webp" }));
      const uploadRes = await app.http.fetch(
        new Request("http://localhost/api/uploads", { method: "POST", body: form }),
      );
      expect(uploadRes.status).toBe(200);
      expect(uploadRes.headers.get("x-content-type-options")).toBe("nosniff");
      const uploadedJson = (await uploadRes.json()) as { storedPath: string; size: number; mimeType: string };
      expect(uploadedJson.storedPath).toStartWith("uploads/");
      expect(uploadedJson.mimeType).toBe("image/webp");
      storage.assertExists(uploadedJson.storedPath);

      // Signed middleware on /api/signed-ping
      const signedPath = await app.signedUrl("/api/signed-ping", { expiresIn: seconds(120) });
      (await app.get(signedPath)).assertOk().assertJson({ signed: true });
      (await app.get(`${signedPath}&evil=1`)).assertForbidden();
      app.travel(seconds(121));
      (await app.get(signedPath)).assertForbidden();

      // Distributed RateLimiter across two apps sharing one MemoryCacheStore
      const app2 = await createStarterTestApp();
      try {
        const sharedCache = new MemoryCacheStore(app.clock);
        app.booted.rateLimiter.setCacheStore(sharedCache);
        app2.booted.rateLimiter.setCacheStore(sharedCache);

        // auth limiter allows 3/min total across both nodes
        (await app.postJson("/api/login-attempt", {})).assertOk();
        (await app2.postJson("/api/login-attempt", {})).assertOk();
        (await app.postJson("/api/login-attempt", {})).assertOk();
        (await app2.postJson("/api/login-attempt", {})).assertTooManyRequests();

        app.travel(minutes(2));
        (await app2.postJson("/api/login-attempt", {})).assertOk();
      } finally {
        await app2.close();
      }

      // Server-rendered view + HeadManager XSS safety
      const head = new HeadManager().title("Safe <Title>");
      const htmlRes = view("<h1>Hello {{ name }}</h1>", { name: "<script>" }, { head });
      expect(await htmlRes.text()).toContain("Hello &lt;script&gt;");
    } finally {
      await app.close();
    }
  });
});
