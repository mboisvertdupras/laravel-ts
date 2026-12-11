import { defineChannels } from "@tamarak/laravel-ts-broadcast";
import type { SafeUser } from "../models/user";

export const appChannels = defineChannels<SafeUser>((channels) => {
  channels.public("announcements");
  channels.private("posts.{postId}", (user) => Boolean(user.id));
  channels.presence("editors.{room}", (user) => ({
    allowed: true,
    id: user.id,
    info: { name: user.name, email: user.email },
  }));
});
