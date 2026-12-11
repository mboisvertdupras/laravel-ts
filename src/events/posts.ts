import { defineEvent } from "@tamarak/laravel-ts-core";

export const PostPublished = defineEvent<{ postId: number }>("PostPublished");
