import { defineMailable } from "@tamarak/laravel-ts-core";

export const PostPublishedMail = defineMailable<{ email: string; title: string }>({
  name: "PostPublishedMail",
  build(payload) {
    return {
      to: [payload.email],
      subject: `Published: ${payload.title}`,
      html: `<p>Your post <strong>${payload.title}</strong> is live.</p>`,
    };
  },
});
