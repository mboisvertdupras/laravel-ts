import { renderTemplate } from "@tamarak/laravel-ts-core";
import { defineNotification } from "@tamarak/laravel-ts-notifications";

export const PostPublishedNotification = defineNotification<{ postId: number; title: string }>({
  name: "PostPublishedNotification",
  via: () => ["mail", "database"],
  toMail(notifiable, payload) {
    return {
      to: notifiable.email ? [notifiable.email] : [],
      subject: `Published: ${payload.title}`,
      html: renderTemplate("<p>Your post <strong>{{title}}</strong> is now live.</p>", {
        title: payload.title,
      }),
    };
  },
  toDatabase(_notifiable, payload) {
    return { postId: payload.postId, title: payload.title };
  },
});

export const VerifyEmailNotification = defineNotification<{ verificationUrl: string }>({
  name: "VerifyEmailNotification",
  via: () => ["mail"],
  toMail(notifiable, payload) {
    return {
      to: notifiable.email ? [notifiable.email] : [],
      subject: "Verify Email Address",
      html: renderTemplate(
        '<p>Verify your account: <a href="{{url}}">{{url}}</a></p>',
        { url: payload.verificationUrl },
      ),
    };
  },
});

export const ResetPasswordNotification = defineNotification<{ token: string; email: string }>({
  name: "ResetPasswordNotification",
  via: () => ["mail"],
  toMail(notifiable, payload) {
    return {
      to: notifiable.email ? [notifiable.email] : [],
      subject: "Reset Password Notification",
      html: renderTemplate(
        "<p>Password reset token for {{email}}: <code>{{token}}</code></p>",
        { email: payload.email, token: payload.token },
      ),
    };
  },
});
