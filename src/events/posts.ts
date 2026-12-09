import { defineEvent } from "@laravel-ts/core";

export const PostPublished = defineEvent<{ postId: number }>("PostPublished");
