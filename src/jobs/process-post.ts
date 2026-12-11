import { defineJob } from "@tamarak/laravel-ts-core";

export const ProcessPost = defineJob<{ postId: number; title: string }>({
  name: "ProcessPost",
  queue: "default",
  tries: 3,
  async handle(_ctx, _payload) {
    // Tier 1 queued job stub
  },
});
