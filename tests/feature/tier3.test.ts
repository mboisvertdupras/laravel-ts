import { Database } from "bun:sqlite";
import { describe, expect, test } from "bun:test";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { ReverbHub, RuntimeBroadcastBus } from "@tamarak/laravel-ts-broadcast";
import { runCli } from "@tamarak/laravel-ts-cli";
import { FakeMail, Lottery, Num, Str } from "@tamarak/laravel-ts-core";
import {
  RuntimeNotificationBus,
  WebhookSlackDriver,
  WebhookSmsDriver,
  defineNotification,
} from "@tamarak/laravel-ts-notifications";
import { BunProcessRunner } from "@tamarak/laravel-ts-runtime-bun";
import { SqliteFtsSearchEngine } from "@tamarak/laravel-ts-search";
import { SocialManager, githubProvider } from "@tamarak/laravel-ts-social";
import { UserFactory } from "../../src/models/user";
import { AuditPackage, AuditTrailFeature } from "../../src/packages/audit-package";
import { appChannels } from "../../src/routes/channels";
import { createStarterTestApp } from "../setup";

describe("Tier 3: Extended Ecosystem (v1.0)", () => {
  test("Str, Num, and deterministic Lottery utilities work cleanly without global mutable state", async () => {
    expect(Str.slug("Laravel TypeScript v1.0!")).toBe("laravel-typescript-v1-0");
    expect(Str.camel("hello_world")).toBe("helloWorld");
    expect(Str.snake("helloWorld")).toBe("hello_world");
    expect(Str.studly("audit-package")).toBe("AuditPackage");
    expect(Str.mask("4111111111114242", "*", 0, 12)).toBe("************4242");
    expect(Str.plural("story", 2)).toBe("stories");
    expect(Str.singular("stories")).toBe("story");

    expect(Num.currency(1299.5, "USD")).toBe("$1,299.50");
    expect(Num.fileSize(1024 * 1024 * 2.5, 1)).toBe("2.5 MB");
    expect(Num.ordinal(23)).toBe("23rd");
    expect(Num.abbreviate(1_250_000, 2)).toBe("1.25M");

    const seq = await Lottery.sequence([true, false, true])
      .winner(() => "win")
      .loser(() => "lose")
      .choose(3);
    expect(seq).toEqual(["win", "lose", "win"]);
    expect(await Lottery.alwaysWin().choose()).toBe(true);
    expect(await Lottery.alwaysLose().choose()).toBe(false);
  });

  test("Broadcasting /broadcasting/auth (200/403), ReverbHub protocol, and app.fakeBroadcast()", async () => {
    const app = await createStarterTestApp();
    try {
      const user = await app.create(UserFactory, { email: "broadcaster@example.com" });

      // Unauthenticated request to /broadcasting/auth is rejected (401 JSON)
      (
        await app.postJson("/broadcasting/auth", {
          channel_name: "private-posts.1",
          socket_id: "12345.6789",
        })
      ).assertUnauthorized();

      // Authenticated user passes private & presence auth checks
      app.actingAs({ id: user.id, name: user.name, email: user.email });
      const authRes = await app.postJson("/broadcasting/auth", {
        channel_name: "presence-editors.room1",
        socket_id: "12345.6789",
      });
      authRes.assertOk();
      const authJson = authRes.json<{ auth: string; channel_data: string }>();
      expect(authJson.auth).toStartWith("reverb-key:");
      expect(JSON.parse(authJson.channel_data)).toMatchObject({ user_id: user.id });

      // Unauthorized unknown private channel returns 403
      (
        await app.postJson("/broadcasting/auth", {
          channel_name: "private-unknown.99",
          socket_id: "12345.6789",
        })
      ).assertForbidden();

      // Real ReverbHub socket lifecycle using signed token returned from /broadcasting/auth
      const hub = new ReverbHub(app.booted.appKey, appChannels);
      const bus = new RuntimeBroadcastBus(hub);
      const received: Array<Record<string, unknown>> = [];
      const sock = hub.connect({ id: "12345.6789", send: (raw) => received.push(JSON.parse(raw)) });
      await hub.handleMessage(
        sock.id,
        JSON.stringify({
          event: "pusher:subscribe",
          data: {
            channel: "presence-editors.room1",
            auth: authJson.auth,
            channel_data: authJson.channel_data,
          },
        }),
      );
      expect(hub.members("presence-editors.room1")).toHaveLength(1);
      await bus.broadcast("presence-editors.room1", "CursorMoved", { x: 10, y: 20 });
      expect(received.some((m) => m.event === "CursorMoved")).toBe(true);

      // FakeBroadcast swap
      const fakeBroadcast = app.fakeBroadcast();
      await app.booted.createAppContext().broadcast.broadcast("announcements", "Release", { v: "1.0" });
      fakeBroadcast.assertSentOn("announcements", "Release");
    } finally {
      await app.close();
    }
  });

  test("OAuth Social PKCE login via FakeHttp & FakeSocial", async () => {
    const app = await createStarterTestApp();
    try {
      const httpFake = app.fakeHttp();
      httpFake.stub("https://github.com/login/oauth/access_token", {
        status: 200,
        body: { access_token: "gho_tier3_token" },
      });
      httpFake.stub("https://api.github.com/user", {
        status: 200,
        body: { id: 77, login: "linus", name: "Linus", email: "linus@example.com" },
      });

      const social = new SocialManager([
        githubProvider({
          clientId: "cid",
          clientSecret: "csec",
          redirectUri: "http://localhost/auth/github/callback",
        }),
      ]);

      const mockReqCtx = {
        ...app.booted.createAppContext(),
        session: {
          bag: new Map<string, unknown>(),
          put(k: string, v: unknown) {
            this.bag.set(k, v);
          },
          pull<T>(k: string): T | undefined {
            const v = this.bag.get(k) as T | undefined;
            this.bag.delete(k);
            return v;
          },
        },
        url: new URL("http://localhost/auth/github/callback"),
      } as any;

      const redir = await social.driver("github").redirectUrl(mockReqCtx);
      const ghUser = await social.driver("github").user(mockReqCtx, {
        code: "oauth-code",
        state: redir.state,
      });
      expect(ghUser.email).toBe("linus@example.com");
      expect(ghUser.token).toBe("gho_tier3_token");

      const fakeSocial = app.fakeSocial().stubUser("github", { id: "99", email: "fake@gh.test" });
      expect((await fakeSocial.driver("github").user(mockReqCtx)).email).toBe("fake@gh.test");
      fakeSocial.assertFetched("github");
    } finally {
      await app.close();
    }
  });

  test("Search (FakeSearch + SQLite FTS5), Slack/SMS channels, ProcessRunner & FakeProcess", async () => {
    const app = await createStarterTestApp();
    try {
      const ctx = app.booted.createAppContext();

      // Search fake & real SQLite FTS5
      const searchFake = app.fakeSearch();
      await ctx.search.upsert("posts", [
        { id: "p1", content: { title: "Reverb WebSockets", tag: "realtime" }, embedding: [1, 0, 0] },
        { id: "p2", content: { title: "Search Guide", tag: "fts5" }, embedding: [0.1, 0.99, 0] },
      ]);
      const hits = await ctx.search.vectorSearch("posts", [1, 0, 0], { minScore: 0.9 });
      expect(hits.map((h) => h.id)).toEqual(["p1"]);
      searchFake.assertIndexed("posts");
      searchFake.assertSearched("posts");

      const sqlite = new Database(":memory:");
      try {
        const fts = new SqliteFtsSearchEngine({
          run: (sql, ...p) => sqlite.query(sql).run(...(p as any[])),
          all: <T>(sql: string, ...p: unknown[]) => sqlite.query(sql).all(...(p as any[])) as T[],
        });
        await fts.upsert("posts", [{ id: "1", content: { title: "Edge SQLite FTS5 Search" } }]);
        expect((await fts.search("posts", "FTS5"))[0]?.id).toBe("1");
      } finally {
        sqlite.close();
      }

      // Slack & SMS channels routed through FakeHttp
      const httpFake = app.fakeHttp();
      httpFake.stub("https://hooks.slack.com/*", { status: 200, body: { ok: true } });
      httpFake.stub("https://sms.provider.test/*", { status: 200, body: { sent: true } });
      app.booted.notifications = new RuntimeNotificationBus(new FakeMail(), null, app.clock, {
        slack: new WebhookSlackDriver(ctx.http),
        sms: new WebhookSmsDriver(ctx.http, "https://sms.provider.test/send", "sms-key"),
      });

      const DeployAlert = defineNotification<{ env: string }>({
        name: "DeployAlert",
        via: () => ["slack", "sms"],
        toSlack: (_u, p) => ({ text: `Deployed to ${p.env}` }),
        toSms: (_u, p) => ({ text: `Deployed ${p.env}` }),
      });

      await ctx.notifications.send(
        {
          id: 1,
          phone: "+15559999",
          routeNotificationFor: (ch) => (ch === "slack" ? "https://hooks.slack.com/services/T1/B1/K1" : undefined),
        },
        DeployAlert,
        { env: "production" },
      );
      httpFake.assertSentCount(2);

      // FakeProcess + real BunProcessRunner
      const procFake = app.fakeProcess();
      procFake.stub("git status*", { exitCode: 0, stdout: "nothing to commit\n" });
      const fakeOut = await ctx.process.run("git status --short");
      expect(fakeOut.stdout).toContain("nothing to commit");
      procFake.assertRan("git status --short");

      const realRunner = new BunProcessRunner();
      const realOut = await realRunner.run(["echo", "hello-tier3"]);
      expect(realOut.successful).toBe(true);
      expect(realOut.stdout.trim()).toBe("hello-tier3");
    } finally {
      await app.close();
    }
  });

  test("Package ecosystem: AuditPackage routes, feature flag, boot hook, and vendor:publish", async () => {
    const app = await createStarterTestApp();
    try {
      // Package route mounted into HTTP kernel automatically
      const pingRes = await app.get("/api/audit/ping");
      pingRes.assertOk().assertJson({ package: "@tamarak/laravel-ts/audit-demo", ok: true });

      // Package feature flag registered automatically
      const features = app.fakeFeature();
      expect(await features.active(AuditTrailFeature)).toBe(true);

      // vendor:publish into temporary folder
      const tmpDir = mkdtempSync(path.join(os.tmpdir(), "starter-vendor-pub-"));
      try {
        const res = await runCli(["vendor:publish", "--tag=audit-config"], {
          appDir: tmpDir,
          packages: [AuditPackage],
        });
        expect(res.exitCode).toBe(0);
        const publishedFile = path.join(tmpDir, "config/audit.ts");
        expect(existsSync(publishedFile)).toBe(true);
        expect(readFileSync(publishedFile, "utf8")).toContain("retentionDays: 90");
      } finally {
        rmSync(tmpDir, { recursive: true, force: true });
      }
    } finally {
      await app.close();
    }
  });
});
