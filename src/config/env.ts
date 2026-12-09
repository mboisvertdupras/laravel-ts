import { z } from "zod/v4";

export const envSchema = z.object({
  APP_NAME: z.string().default("Laravel TS"),
  APP_KEY: z.string().min(16).default("laravel-ts-dev-key-32-bytes-minimum"),
  STRIPE_KEY: z.string().default("sk_test_stub"),
});

export type AppEnv = z.infer<typeof envSchema>;
