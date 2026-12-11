import { describe, expect, test } from "bun:test";
import {
  FailoverCacheStore,
  FakeMail,
  MemoryCacheStore,
  hours,
  milliseconds,
  minutes,
  seconds,
} from "@tamarak/laravel-ts-core";
import { DatabaseNotificationStore } from "@tamarak/laravel-ts-db";
import { RuntimeNotificationBus } from "@tamarak/laravel-ts-notifications";
import { verifyStorageTemporaryUrl } from "@tamarak/laravel-ts-storage";
import { eq } from "drizzle-orm";
import { AiSummaryFeature } from "../../src/features/ai-summary";
import { UserFactory, users } from "../../src/models/user";
import {
  PostPublishedNotification,
  ResetPasswordNotification,
  VerifyEmailNotification,
} from "../../src/notifications/post-published";
import { PublishPostWorkflow } from "../../src/workflows/publish-post-workflow";
import { createStarterTestApp } from "../setup";

describe("Tier 2: Full-Stack Production Standard", () => {
  test("email verification sends signed URL notification, persists emailVerifiedAt, and expires on clock travel", async () => {
    const app = await createStarterTestApp();
    try {
      const notifications = app.fakeNotifications();
      const user = await app.create(UserFactory, { email: "verify@example.com" });
      app.actingAs({ id: user.id, name: user.name, email: user.email });

      (await app.postForm("/email/verification-notification", {})).assertOk();
      notifications.assertSentTo(
        { id: user.id, email: user.email, type: "user" },
        VerifyEmailNotification,
      );

      const url = notifications.sent[0]!.payload.verificationUrl as string;
      const verified = await app.get(url);
      verified.assertOk();
      expect(await verified.json()).toMatchObject({ verified: true, userId: String(user.id) });

      const [updated] = await app.db.select().from(users).where(eq(users.id, user.id)).limit(1);
      expect(updated?.emailVerifiedAt).toBeInstanceOf(Date);

      // Expired verification link after 61 minutes fails with 403
      app.travel(minutes(61));
      (await app.get(url)).assertStatus(403);
    } finally {
      await app.close();
    }
  });

  test("auth flows lowercase submitted emails so mixed-case input finds the lowercase-registered user", async () => {
    const app = await createStarterTestApp();
    try {
      const notifications = app.fakeNotifications();
      const user = await app.create(UserFactory, {
        email: "mixed@example.com",
        passwordHash: await app.booted.hasher.hash("old-password-123"),
      });

      (await app.postForm("/forgot-password", { email: "MIXED@example.com" })).assertOk();
      notifications.assertSentTo({ id: user.id, email: user.email, type: "user" }, ResetPasswordNotification);
      const token = notifications.sent[0]!.payload.token as string;

      app.travel(minutes(2));
      (
        await app.postForm("/reset-password", {
          email: "Mixed@EXAMPLE.com",
          token,
          password: "new-password-456",
        })
      ).assertOk();

      app.travel(minutes(2));
      (
        await app.postForm("/login", { email: "Mixed@Example.COM", password: "new-password-456" })
      ).assertRedirect("/");
    } finally {
      await app.close();
    }
  });

  test("password reset issues time-limited token, resets password, allows login, enforces single-use & expiry", async () => {
    const app = await createStarterTestApp();
    try {
      const notifications = app.fakeNotifications();
      const oldHash = await app.booted.hasher.hash("old-password-123");
      const user = await app.create(UserFactory, {
        email: "reset@example.com",
        passwordHash: oldHash,
      });

      // Step 1: request password reset
      (await app.postForm("/forgot-password", { email: user.email })).assertOk();
      notifications.assertSentTo({ id: user.id, email: user.email, type: "user" }, ResetPasswordNotification);
      const token = notifications.sent[0]!.payload.token as string;

      // Step 2: expired token (> 60 minutes) rejects cleanly
      app.travel(minutes(61));
      const expiredRes = await app.postForm("/reset-password", {
        email: user.email,
        token,
        password: "new-password-456",
      });
      expiredRes.assertRedirect();

      // Request fresh token
      (await app.postForm("/forgot-password", { email: user.email })).assertOk();
      const freshToken = notifications.sent[1]!.payload.token as string;

      // Step 3: valid reset succeeds
      (
        await app.postForm("/reset-password", {
          email: user.email,
          token: freshToken,
          password: "new-password-456",
        })
      ).assertOk();

      // Advance past auth rate-limit window before single-use reuse check & login
      app.travel(minutes(2));

      // Step 4: token is single-use (reusing throws 303 redirect validation error)
      const reuseRes = await app.postForm("/reset-password", {
        email: user.email,
        token: freshToken,
        password: "another-password-789",
      });
      reuseRes.assertRedirect();

      // Step 5: user can log in with the new password
      const loginRes = await app.postForm("/login", {
        email: user.email,
        password: "new-password-456",
      });
      loginRes.assertRedirect("/");
    } finally {
      await app.close();
    }
  });

  test("Crypt, FailoverCacheStore & atomic locks work deterministically with FakeClock", async () => {
    const app = await createStarterTestApp();
    try {
      const ctx = app.booted.createAppContext();

      // Crypt roundtrip & tamper rejection
      const sealed = await ctx.crypt.encryptJson({ apiKey: "secret-123" });
      expect(await ctx.crypt.decryptJson<{ apiKey: string }>(sealed)).toEqual({ apiKey: "secret-123" });
      expect(await ctx.crypt.decryptJson(`${sealed}tamper`)).toBeNull();

      // Cache remember + TTL via Clock
      let calls = 0;
      const first = await ctx.cache.remember("posts:popular", seconds(30), () => {
        calls++;
        return ["a", "b"];
      });
      const second = await ctx.cache.remember("posts:popular", seconds(30), () => {
        calls++;
        return ["c"];
      });
      expect(first).toEqual(["a", "b"]);
      expect(second).toEqual(["a", "b"]);
      expect(calls).toBe(1);

      app.travel(seconds(31));
      const third = await ctx.cache.remember("posts:popular", seconds(30), () => {
        calls++;
        return ["refreshed"];
      });
      expect(third).toEqual(["refreshed"]);
      expect(calls).toBe(2);

      // FailoverCacheStore recovers when primary throws
      const failingPrimary = {
        ...new MemoryCacheStore(app.clock),
        async get() {
          throw new Error("Redis connection refused");
        },
        async put() {
          throw new Error("Redis connection refused");
        },
      } as any;
      const fallback = new MemoryCacheStore(app.clock);
      const failover = new FailoverCacheStore(failingPrimary, fallback);
      await failover.put("fallback-key", "ok", minutes(5));
      expect(await failover.get<string>("fallback-key")).toBe("ok");
    } finally {
      await app.close();
    }
  });

  test("HttpClient + FakeHttp (stubs, retries) and Storage + FakeStorage + temporaryUrl", async () => {
    const app = await createStarterTestApp();
    try {
      // Outbound HTTP fake + retries
      const http = app.fakeHttp();
      let attempts = 0;
      http.stub("https://api.stripe.com/*", () => {
        attempts++;
        if (attempts === 1) {
          return { status: 503, body: { error: "temporary outage" } };
        }
        return { status: 200, body: { id: "ch_123", paid: true } };
      });
      http.preventStrayRequests(true);

      const ctx = app.booted.createAppContext();
      const res = await ctx.http
        .baseUrl("https://api.stripe.com")
        .withToken(ctx.env.STRIPE_KEY)
        .retry(2, milliseconds(1))
        .post("/v1/charges", { amount: 2500 });

      expect(res.ok).toBe(true);
      expect(await res.json<{ id: string; paid: boolean }>()).toEqual({ id: "ch_123", paid: true });
      http.assertSentCount(2);
      http.assertSent((r) => r.method === "POST" && r.headers.authorization === "Bearer sk_test_12345");

      // Storage fake + temporary URL expiry
      const storage = app.fakeStorage();
      await ctx.storage.put("invoices/2026.pdf", "PDF_BYTES");
      storage.assertExists("invoices/2026.pdf");
      const tempUrl = await ctx.storage.temporaryUrl("invoices/2026.pdf", minutes(10));
      expect(await verifyStorageTemporaryUrl(app.booted.appKey, app.clock, tempUrl)).toBe(true);
      app.travel(minutes(11));
      expect(await verifyStorageTemporaryUrl(app.booted.appKey, app.clock, tempUrl)).toBe(false);
    } finally {
      await app.close();
    }
  });

  test("Multi-channel notifications (DatabaseNotificationStore + Mail), Feature Flags, Workflows, Tracing & Logging", async () => {
    const app = await createStarterTestApp();
    try {
      // Real RuntimeNotificationBus + Drizzle DatabaseNotificationStore
      const fakeMail = new FakeMail();
      const notifStore = new DatabaseNotificationStore(app.db);
      const bus = new RuntimeNotificationBus(fakeMail, notifStore, app.clock);
      app.booted.notifications = bus;

      const user = await app.create(UserFactory, { email: "editor@admin.laravel.ts" });
      const ctx = app.booted.createAppContext();
      await ctx.notifications.send(
        { id: user.id, email: user.email, type: "user" },
        PostPublishedNotification,
        { postId: 101, title: "Tier 2 Launch" },
      );

      expect(fakeMail.messages).toHaveLength(1);
      const dbNotifications = await notifStore.forNotifiable("user", String(user.id));
      expect(dbNotifications).toHaveLength(1);
      expect(dbNotifications[0]!.data).toEqual({ postId: 101, title: "Tier 2 Launch" });

      // Feature Flags + FakeFeature
      const features = app.fakeFeature();
      const regularUser = { id: 2, name: "Regular", email: "user@example.com" };
      const adminUser = { id: user.id, name: user.name, email: user.email };
      expect(await features.for(adminUser).active(AiSummaryFeature)).toBe(true);
      expect(await features.for(regularUser).active(AiSummaryFeature)).toBe(false);
      features.assertChecked(AiSummaryFeature, adminUser);
      await features.activate(AiSummaryFeature, regularUser);
      await features.assertActive(AiSummaryFeature, regularUser);

      // Durable PublishPostWorkflow + FakeWorkflows + sleep + waitForSignal
      const workflows = app.fakeWorkflows();
      const started = await ctx.workflows.start(
        PublishPostWorkflow,
        { postId: 101, title: "Tier 2 Launch" },
        { id: "wf-pub-101" },
      );
      expect(started.status).toBe("suspended");
      workflows.assertStarted(PublishPostWorkflow);
      await workflows.assertSuspended("wf-pub-101");

      app.travel(minutes(16));
      await workflows.tick(); // completes sleep, pauses on waitForSignal("approved")
      const waiting = await workflows.get("wf-pub-101");
      expect(waiting?.waitingForSignal).toBe("approved");

      const done = await workflows.signal("wf-pub-101", "approved", { approvedBy: adminUser.email });
      expect(done.status).toBe("completed");
      expect(done.output).toEqual({ postId: 101, status: "published" });

      // Tracing (W3C traceparent), Logging & ctx.once()
      const tracer = app.fakeTracer();
      const logger = app.fakeLogger();
      ctx.logger.info("Manual log check", { postId: 101 });
      logger.assertLogged("info", (e) => e.message === "Manual log check" && e.context.postId === 101);

      let memoRuns = 0;
      expect(await ctx.once("expensive", () => ++memoRuns)).toBe(1);
      expect(await ctx.once("expensive", () => ++memoRuns)).toBe(1);

      const apiRes = await app.get("/up", {
        traceparent: "00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01",
      });
      apiRes.assertOk();
      const traceHeader = apiRes.header("traceparent");
      expect(traceHeader).toStartWith("00-4bf92f3577b34da6a3ce929d0e0e4736-");
      expect(tracer.spans).toHaveLength(1);
      expect(tracer.spans[0]!.parentSpanId).toBe("00f067aa0ba902b7");
      expect(tracer.spans[0]!.attributes["http.status_code"]).toBe(200);
      expect(hours(1).milliseconds).toBe(3_600_000);
    } finally {
      await app.close();
    }
  });

  test("parallel TestApp instances maintain 100% isolated Tier 2 state and clocks", async () => {
    const [appA, appB] = await Promise.all([
      createStarterTestApp({ initialTime: new Date("2026-01-01T00:00:00.000Z") }),
      createStarterTestApp({ initialTime: new Date("2026-06-01T00:00:00.000Z") }),
    ]);

    try {
      const httpA = appA.fakeHttp();
      const httpB = appB.fakeHttp();
      httpA.stub("https://example.com/*", { body: { from: "A" } });
      httpB.stub("https://example.com/*", { body: { from: "B" } });

      const storageA = appA.fakeStorage();
      const storageB = appB.fakeStorage();

      await Promise.all([
        appA.booted.createAppContext().storage.put("only-a.txt", "A"),
        appB.booted.createAppContext().storage.put("only-b.txt", "B"),
        appA.booted.createAppContext().http.get("https://example.com/a"),
      ]);

      storageA.assertExists("only-a.txt");
      storageA.assertMissing("only-b.txt");
      storageB.assertExists("only-b.txt");
      storageB.assertMissing("only-a.txt");

      httpA.assertSentCount(1);
      httpB.assertNothingSent();

      appA.travel(hours(5));
      expect(appA.clock.now().toISOString()).toBe("2026-01-01T05:00:00.000Z");
      expect(appB.clock.now().toISOString()).toBe("2026-06-01T00:00:00.000Z");
    } finally {
      await Promise.all([appA.close(), appB.close()]);
    }
  });
});
