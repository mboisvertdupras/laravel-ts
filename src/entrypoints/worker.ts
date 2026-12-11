import { toCloudflareWorker, type CloudflareQueueEnvelope } from "@tamarak/laravel-ts-runtime-cloudflare";
import { appConfig } from "../app";

export interface WorkerEnv extends Record<string, unknown> {
  DB: D1Database;
  CACHE_KV?: KVNamespace;
  STORAGE_BUCKET?: R2Bucket;
  JOBS_QUEUE?: Queue<CloudflareQueueEnvelope>;
  APP_NAME?: string;
  APP_KEY?: string;
  STRIPE_KEY?: string;
}

export default toCloudflareWorker<WorkerEnv>(appConfig, {
  database: (env) => ({ driver: "d1", binding: env.DB }),
  kv: (env) => env.CACHE_KV,
  r2: (env) => env.STORAGE_BUCKET,
  queue: (env) => env.JOBS_QUEUE,
});
