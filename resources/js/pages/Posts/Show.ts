import type { InferPageProps } from "@tamarak/laravel-ts-http";
import type { show } from "../../../../src/http/handlers/posts";

export type ShowProps = InferPageProps<typeof show>;

export function renderShowText(props: ShowProps): string {
  return `${props.post.title}: ${props.post.body}`;
}
