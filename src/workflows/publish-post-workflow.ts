import { hours, minutes } from "@tamarak/laravel-ts-core";
import { defineWorkflow } from "@tamarak/laravel-ts-workflow";
import type { AppContext } from "../app";

export const PublishPostWorkflow = defineWorkflow<
  { postId: number; title: string },
  { postId: number; status: "published" | "expired" },
  AppContext
>({
  name: "PublishPostWorkflow",
  version: 1,
  async run(run, input) {
    await run.step("prepare-review", async () => {
      run.app.logger.info("Prepared post review workflow", { postId: input.postId });
      return { prepared: true };
    });

    await run.sleep("review-window", minutes(15));

    const approval = await run.waitForSignal<{ approvedBy: string }>("editor-approval", "approved", {
      timeout: hours(24),
    });

    if (approval.timedOut) {
      return { postId: input.postId, status: "expired" };
    }

    return { postId: input.postId, status: "published" };
  },
});
