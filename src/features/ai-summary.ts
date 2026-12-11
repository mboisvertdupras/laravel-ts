import { defineFeature } from "@tamarak/laravel-ts-core";
import type { SafeUser } from "../models/user";

export const AiSummaryFeature = defineFeature<SafeUser | undefined, boolean>({
  name: "ai-summary",
  resolve: (_ctx, user) => Boolean(user && user.email.endsWith("@admin.laravel.ts")),
});
