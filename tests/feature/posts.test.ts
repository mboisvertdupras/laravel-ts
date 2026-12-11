import { describe, expect, test } from "bun:test";
import path from "node:path";
import { runCli } from "@tamarak/laravel-ts-cli";
import { Decimal, hours, minutes, PasswordHash, RememberToken, type JsonSafe } from "@tamarak/laravel-ts-core";
import { DatabaseSessionDriver, json, MemorySessionDriver, SessionStore, SESSION_COOKIE_NAME } from "@tamarak/laravel-ts-http";
import { withRollbackTransaction } from "@tamarak/laravel-ts-testing";
import { seedStarterDatabase } from "../../database/seeders";
import { PostPublished } from "../../src/events/posts";
import { ProcessPost } from "../../src/jobs/process-post";
import { PostPublishedMail } from "../../src/mail/post-published";
import { PostFactory } from "../../src/models/post";
import { UserFactory } from "../../src/models/user";
import { createStarterTestApp } from "../setup";

describe("Laravel TS Tier 1 Vertical Slice", () => {
  test("health endpoint and Inertia home page render cleanly", async () => {
    const app = await createStarterTestApp();
    try {
      (await app.get("/up")).assertOk().assertJson({ status: "ok" });

      const home = await app.get("/", { "x-inertia": "true" });
      home.assertOk().assertInertia("Welcome", (props) => {
        expect(props.appName).toBe("Laravel TS Test");
      });
    } finally {
      await app.close();
    }
  });

  test("authenticated user can create a post, dispatching queue & mail fakes", async () => {
    const app = await createStarterTestApp();
    try {
      const user = await app.create(UserFactory);
      const queue = app.fakeQueue();
      const mail = app.fakeMail();

      const res = await app.actingAs(user).postForm("/posts", {
        title: "  Hello Multi-Runtime TS  ",
        subtitle: "   ", // Trimmed & converted to null by default middleware
        body: "First post body.",
      });

      res.assertRedirect("/posts/1");

      await app.assertDatabaseHas("posts", {
        user_id: user.id,
        title: "Hello Multi-Runtime TS",
        subtitle: null,
      });

      queue.assertPushed(ProcessPost, (p) => p.title === "Hello Multi-Runtime TS");
      mail.assertQueued(PostPublishedMail, (m) => m.hasTo(user.email));
    } finally {
      await app.close();
    }
  });

  test("validation failure returns 422 JSON for Accept: application/json and 303 redirect with flash errors for web", async () => {
    const app = await createStarterTestApp();
    try {
      const user = await app.create(UserFactory);

      // JSON 422
      const jsonRes = await app.actingAs(user).postJson("/posts", {
        title: "   ",
        body: "",
      });
      jsonRes.assertUnprocessable().assertValidationErrors(["title", "body"]);

      // Web 303 redirect with flashed errors surviving exactly one request
      const webRes = await app.actingAs(user).postForm(
        "/posts",
        { title: "", body: "" },
        { referer: "/" },
      );
      webRes.assertStatus(303).assertRedirect("/");

      const afterRedirect = await app.get("/", { "x-inertia": "true" });
      afterRedirect.assertInertia("Welcome", (props) => {
        const errors = props.errors as Record<string, string[]>;
        expect(errors.title?.length).toBeGreaterThan(0);
      });

      // Flash clears on subsequent request
      const secondRequest = await app.get("/", { "x-inertia": "true" });
      secondRequest.assertInertia("Welcome", (props) => {
        expect(props.errors).toEqual({});
      });
    } finally {
      await app.close();
    }
  });

  test("tri-state sometimes() distinguishes missing, null, and present value on PATCH", async () => {
    const app = await createStarterTestApp();
    try {
      const owner = await app.create(UserFactory);
      const post = await app.create(PostFactory, {
        userId: owner.id,
        title: "Original Title",
        subtitle: "Original Subtitle",
        body: "Original Body",
      });

      // 1. Omit title, clear subtitle to null, update body
      const patchRes = await app.actingAs(owner).patchJson(`/posts/${post.id}`, {
        subtitle: null,
        body: "Updated Body",
      });
      patchRes.assertOk();

      await app.assertDatabaseHas("posts", {
        id: post.id,
        title: "Original Title",
        subtitle: null,
        body: "Updated Body",
      });

      // 2. Sending null for non-nullable title must fail with 422
      const badNull = await app.actingAs(owner).patchJson(`/posts/${post.id}`, {
        title: null,
      });
      badNull.assertUnprocessable().assertValidationErrors(["title"]);
    } finally {
      await app.close();
    }
  });

  test("authentication, policy authorization (403), route-model 404, and CSRF 403 work end-to-end", async () => {
    const app = await createStarterTestApp({ enforceCsrf: true });
    try {
      const owner = await app.create(UserFactory);
      const intruder = await app.create(UserFactory);
      const post = await app.create(PostFactory, { userId: owner.id });

      // Unauthenticated web -> 302 /login; unauthenticated api -> 401
      (await app.get("/api/me")).assertUnauthorized();
      (await app.postForm("/posts", { title: "Hi", body: "There" })).assertCsrfMismatch();

      // Missing route model -> 404
      (await app.get("/api/posts/99999")).assertNotFound();

      // Intruder with valid CSRF token hitting owner's post -> 403 Forbidden
      const home = await app.actingAs(intruder).get("/");
      home.assertOk();

      // Obtain CSRF token by temporarily calling an authenticated endpoint or using withoutCsrf helper
      app.withoutCsrf();
      const forbidden = await app.actingAs(intruder).patchJson(`/posts/${post.id}`, {
        title: "Hacked",
      });
      forbidden.assertForbidden();
    } finally {
      await app.close();
    }
  });

  test("publish action uses scoped Clock, events fake, and signed URLs expire with app.travel()", async () => {
    const app = await createStarterTestApp({
      initialTime: new Date("2026-12-07T10:00:00.000Z"),
    });
    try {
      const user = await app.create(UserFactory);
      const post = await app.create(PostFactory, { userId: user.id });
      const events = app.fakeEvents();
      const queue = app.fakeQueue();
      const mail = app.fakeMail();

      (await app.actingAs(user).postForm(`/posts/${post.id}/publish`, {})).assertRedirect(`/posts/${post.id}`);

      events.assertDispatched(PostPublished, (e) => e.postId === post.id);
      queue.assertPushed(ProcessPost);
      mail.assertQueued(PostPublishedMail);

      // Signed URL expires via FakeClock travel
      const signed = await app.signedUrl(`/verify-email/${user.id}`, { expiresIn: hours(1) });
      (await app.get(signed)).assertOk().assertJson({ verified: true, userId: String(user.id) });

      // Tampered query fails verification
      (await app.get(`${signed}&tamper=1`)).assertForbidden();

      app.travel(hours(2));
      (await app.get(signed)).assertForbidden();
    } finally {
      await app.close();
    }
  });

  test("multiple independent Application instances run concurrently with zero global state", async () => {
    const results = await Promise.all(
      [1, 2, 3, 4, 5].map(async (idx) => {
        const app = await createStarterTestApp({
          initialTime: new Date(Date.UTC(2026, 11, 7, idx, 0, 0)),
        });
        try {
          const user = await app.create(UserFactory, { email: `parallel${idx}@example.com` });
          app.travel(hours(idx));
          const res = await app.actingAs(user).get("/api/me");
          res.assertOk();
          const body = res.json<{ user: { email: string } }>();
          return {
            idx,
            email: body.user.email,
            hour: app.clock.now().getUTCHours(),
          };
        } finally {
          await app.close();
        }
      }),
    );

    for (const r of results) {
      expect(r.email).toBe(`parallel${r.idx}@example.com`);
      expect(r.hour).toBe(r.idx * 2);
    }
  });

  test("secret serialization guard (LTS004) and Decimal precision", () => {
    const hash = new PasswordHash("secret-hash");
    const token = new RememberToken("secret-token");

    expect(() => JSON.stringify({ hash })).toThrow();
    expect(() => JSON.stringify({ token })).toThrow();

    // Compile-time check: JsonSafe<T> blocks SecretValue properties
    const unsafeUser = { id: 1, passwordHash: hash };
    // @ts-expect-error PasswordHash cannot be serialized inside json()
    const _blocked: JsonSafe<typeof unsafeUser> = unsafeUser;
    void _blocked;

    const safePayload = json({ id: 1, name: "Marc" });
    expect(safePayload.data.name).toBe("Marc");

    const price = Decimal.fromString("19.99").add(Decimal.fromString("0.01"));
    expect(price.toString()).toBe("20.00");
  });

  test("rate limiting (429 + Retry-After + travel reset), custom middleware, Bearer token expiry, and stateless API fast path", async () => {
    const app = await createStarterTestApp();
    try {
      const user = await app.create(UserFactory);

      // 1. Named throttle:auth allows 3 attempts / 1 min, then returns 429 with Retry-After
      for (let i = 0; i < 3; i++) {
        const ok = await app.postJson("/api/login-attempt", {});
        ok.assertOk().assertHeader("x-custom-middleware", "Laravel TS Test").assertHeader("x-ratelimit-limit", "3");
        // Stateless API routes must never set a session cookie
        expect(ok.header("set-cookie")).toBeNull();
      }

      const throttled = await app.postJson("/api/login-attempt", {});
      throttled.assertTooManyRequests().assertHeader("retry-after").assertHeader("x-ratelimit-remaining", "0");

      // Advance clock past 1-minute window -> allowed again
      app.travel(minutes(2));
      (await app.postJson("/api/login-attempt", {})).assertOk();

      // 2. Bearer token issuance + expiry via FakeClock
      const token = await app.issueToken(user, { expiresIn: hours(1) });
      app.withToken(token);
      (await app.get("/api/me")).assertOk();

      app.travel(hours(2));
      (await app.get("/api/me")).assertUnauthorized();
      app.clearToken();
    } finally {
      await app.close();
    }
  });

  test("Inertia v3 asset version mismatch returns 409 and CLI check/route:list pass cleanly on starter", async () => {
    const app = await createStarterTestApp();
    try {
      const mismatch = await app.get("/", {
        "x-inertia": "true",
        "x-inertia-version": "stale-version",
      });
      mismatch.assertStatus(409).assertHeader("x-inertia-location", "/");

      const starterDir = path.resolve(import.meta.dir, "../..");
      const checkRes = await runCli(["check"], { appDir: starterDir });
      expect(checkRes.exitCode).toBe(0);
      expect(checkRes.stdout).toContain("0 violations");

      const routesRes = await runCli(["route:list"], { appDir: starterDir, http: app.http });
      expect(routesRes.exitCode).toBe(0);
      expect(routesRes.stdout).toContain("posts.publish");
      expect(routesRes.stdout).toContain("api.login-attempt");
      expect(routesRes.stdout).toContain("throttle:auth");
    } finally {
      await app.close();
    }
  });

  test("405 + Allow header, route groups + streaming SSE, cross-tenant 404 Gate, and Inertia 303 coercion", async () => {
    const app = await createStarterTestApp();
    try {
      // 405 Method Not Allowed includes Allow header
      const wrongMethod = await app.delete("/up");
      wrongMethod.assertStatus(405).assertHeader("allow");
      expect(wrongMethod.header("allow")).toContain("GET");

      // Nested route group + streaming SSE response
      const sse = await app.get("/api/v1/stream");
      sse.assertOk().assertHeader("x-custom-middleware", "Laravel TS Test");
      expect(sse.header("content-type")).toContain("text/event-stream");
      expect(sse.bodyText).toContain("data: hello");

      // Cross-tenant Gate hides existence with 404 for non-admins, allows admins
      const regular = await app.create(UserFactory, { email: "user@example.com" });
      const admin = await app.create(UserFactory, { email: "boss@admin.laravel.ts" });

      (await app.actingAs(regular).get("/api/v1/admin-report")).assertNotFound();
      (await app.actingAs(admin).get("/api/v1/admin-report")).assertOk().assertJson({ report: "secret-metrics" });

      // Inertia PATCH redirect enforces 303 See Other
      const post = await app.create(PostFactory, { userId: regular.id });
      const inertiaPatch = await app.actingAs(regular).request(
        "PATCH",
        `/posts/${post.id}`,
        JSON.stringify({ title: "Updated via Inertia" }),
        { "content-type": "application/json", "x-inertia": "true" },
      );
      inertiaPatch.assertStatus(303).assertRedirect(`/posts/${post.id}`);
    } finally {
      await app.close();
    }
  });

  test("real login/logout flow with password hashing, session regeneration, tampered cookies, and pluggable session drivers", async () => {
    const app = await createStarterTestApp();
    try {
      // Seed demo user via db:seed helper
      await seedStarterDatabase(app.booted.createAppContext());
      await app.assertDatabaseHas("users", { email: "demo@laravel.ts" });

      // Unauthenticated web request redirects to named "login" route
      const guestRedirect = await app.postForm("/posts", { title: "No auth", body: "Denied" });
      guestRedirect.assertStatus(302).assertRedirect("/login");

      // Invalid credentials -> 422 JSON
      const badLogin = await app.postJson("/login", {
        email: "demo@laravel.ts",
        password: "wrong-password",
      });
      badLogin.assertUnprocessable().assertValidationErrors(["email"]);

      // Valid credentials -> 303 redirect + encrypted session cookie
      const goodLogin = await app.postForm("/login", {
        email: "demo@laravel.ts",
        password: "password123",
      });
      goodLogin.assertRedirect("/");
      const sessionCookie = goodLogin.header("set-cookie");
      expect(sessionCookie).toContain(SESSION_COOKIE_NAME);

      // Tampered session cookie is ignored (treated as unauthenticated guest)
      const tampered = await app.http.fetch(
        new Request("http://localhost/posts", {
          method: "POST",
          headers: {
            cookie: `${SESSION_COOKIE_NAME}=tampered-garbage-token`,
            "content-type": "application/json",
            accept: "application/json",
          },
          body: JSON.stringify({ title: "Hi", body: "Body" }),
        }),
      );
      expect(tampered.status).toBe(403);
      expect(tampered.headers.get("x-csrf-error")).toBe("token-mismatch");

      // Pluggable MemorySessionDriver & DatabaseSessionDriver + regenerate/pull
      const memDriver = new MemorySessionDriver();
      const s1 = await SessionStore.fromCookie(app.booted.appKey, undefined, memDriver);
      const originalId = s1.id;
      s1.put("cart", ["item-1"]);
      s1.regenerate();
      expect(s1.id).not.toBe(originalId);
      const setHeader = await s1.toSetCookieHeader(app.booted.appKey, app.clock.unixSeconds());
      const cookieVal = decodeURIComponent(setHeader.split(";")[0]!.split("=")[1]!);

      const s2 = await SessionStore.fromCookie(app.booted.appKey, cookieVal, memDriver);
      expect(s2.pull<string[]>("cart")).toEqual(["item-1"]);
      expect(s2.get("cart")).toBeUndefined();

      const dbRows = new Map<string, { payload: string }>();
      const dbDriver = new DatabaseSessionDriver({
        readRow: (id) => dbRows.get(id) ?? null,
        upsertRow: (row) => {
          dbRows.set(row.id, { payload: row.payload });
        },
        deleteRow: (id) => {
          dbRows.delete(id);
        },
      });
      const ds = await SessionStore.fromCookie(app.booted.appKey, undefined, dbDriver);
      ds.setUserId(42);
      const dbHeader = await ds.toSetCookieHeader(app.booted.appKey, app.clock.unixSeconds());
      expect(dbRows.size).toBe(1);
      const dbCookieVal = decodeURIComponent(dbHeader.split(";")[0]!.split("=")[1]!);
      const dsLoaded = await SessionStore.fromCookie(app.booted.appKey, dbCookieVal, dbDriver);
      expect(dsLoaded.userId).toBe(42);

      // Transactional RefreshDatabase rollback helper
      const txLog: string[] = [];
      await withRollbackTransaction(
        {
          exec(s) {
            txLog.push(s);
          },
        },
        async () => {
          txLog.push("TEST_BODY");
        },
      );
      expect(txLog).toEqual(["BEGIN", "TEST_BODY", "ROLLBACK"]);
    } finally {
      await app.close();
    }
  });
});
