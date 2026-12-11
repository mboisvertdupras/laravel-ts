import type { Clock } from "@tamarak/laravel-ts-core";
import type { AppEnv } from "./config/env";

export class StripeClient {
  constructor(private readonly key: string) {}

  async charge(cents: number, signal?: AbortSignal): Promise<{ id: string; cents: number }> {
    void signal;
    return { id: `pi_${this.key.slice(0, 6)}`, cents };
  }
}

export function createServices(env: AppEnv, _app: { clock: Clock }) {
  return {
    stripe: new StripeClient(env.STRIPE_KEY),
  };
}

export type AppServices = ReturnType<typeof createServices>;
