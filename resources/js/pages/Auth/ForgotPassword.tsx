import { useForm } from "@inertiajs/react";
import type { FormEvent } from "react";

export default function ForgotPassword() {
  const { data, setData, post, processing, errors } = useForm({ email: "" });

  function submit(e: FormEvent) {
    e.preventDefault();
    post("/forgot-password");
  }

  return (
    <main className="mx-auto max-w-md p-8">
      <h1 className="text-2xl font-semibold tracking-tight">Forgot password</h1>
      <form onSubmit={submit} className="mt-6 space-y-4">
        <div>
          <label className="block text-sm font-medium" htmlFor="email">
            Email address
          </label>
          <input
            id="email"
            type="email"
            value={data.email}
            onChange={(e) => setData("email", e.target.value)}
            className="mt-1 w-full rounded border px-3 py-2"
            required
          />
          {errors.email ? <p className="mt-1 text-sm text-red-600">{errors.email}</p> : null}
        </div>
        <button
          type="submit"
          disabled={processing}
          className="w-full rounded bg-neutral-900 px-4 py-2 text-white disabled:opacity-50"
        >
          Send reset link
        </button>
      </form>
    </main>
  );
}
