import { serveBun } from "@tamarak/laravel-ts-runtime-bun";
import { appConfig } from "../app";

if (import.meta.main) {
  const running = await serveBun(appConfig, {
    sqliteFilename: Bun.env.DB_FILE ?? ":memory:",
  });
  console.log(`Laravel TS listening on http://localhost:${running.server.port}`);
}
