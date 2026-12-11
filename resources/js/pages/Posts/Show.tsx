import type { InferPageProps } from "@tamarak/laravel-ts-inertia";
import type { show } from "../../../../src/http/handlers/posts";

export type ShowProps = InferPageProps<typeof show>;

export default function Show({ post }: ShowProps) {
  return (
    <main className="mx-auto max-w-2xl p-8">
      <h1 className="text-3xl font-semibold tracking-tight">{post.title}</h1>
      {post.subtitle ? <p className="mt-2 text-neutral-600">{post.subtitle}</p> : null}
      <article className="mt-6 leading-relaxed">{post.body}</article>
    </main>
  );
}
