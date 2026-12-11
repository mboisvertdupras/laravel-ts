import { broadcastingAuthHandler } from "@tamarak/laravel-ts-broadcast";
import type { RouteGroup } from "@tamarak/laravel-ts-http";
import { appChannels } from "./channels";
import * as auth from "../http/handlers/auth";
import * as passwordReset from "../http/handlers/password-reset";
import * as posts from "../http/handlers/posts";
import { sendVerification, verifyEmail } from "../http/handlers/verify-email";
import * as welcome from "../http/handlers/welcome";

export function webRoutes(web: RouteGroup) {
  web.get("/", welcome.show).name("home");
  web.get("/login", auth.showLogin).name("login").middleware("guest");
  web.post("/login", auth.login).name("login.store").middleware("guest", "throttle:auth");
  web.post("/logout", auth.logout).name("logout").middleware("auth");

  web.post("/forgot-password", passwordReset.forgotPassword).name("password.email").middleware("guest", "throttle:auth");
  web.post("/reset-password", passwordReset.resetPassword).name("password.update").middleware("guest", "throttle:auth");

  web
    .post("/email/verification-notification", sendVerification)
    .name("verification.send")
    .middleware("auth", "throttle:auth");
  web.get("/verify-email/:id", verifyEmail).name("verification.verify");

  web.resource("posts", posts).middleware("auth", { except: ["index", "show"] });
  web.post("/posts/:post/publish", posts.publish).name("posts.publish").middleware("auth");
  web.post("/broadcasting/auth", broadcastingAuthHandler(appChannels)).name("broadcasting.auth").middleware("auth");
}
