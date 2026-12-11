import { laravelSqliteTables } from "@tamarak/laravel-ts-db";
import { posts, postsRelations } from "./post";
import { passwordResetTokens, users } from "./user";

export const schema = {
  users,
  passwordResetTokens,
  posts,
  postsRelations,
  ...laravelSqliteTables(),
};

export { users, passwordResetTokens, posts, postsRelations };
