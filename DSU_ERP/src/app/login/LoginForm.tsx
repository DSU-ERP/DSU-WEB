"use client";
import { useActionState, useState } from "react";
import Link from "next/link";
import { ArrowRight, Eye, EyeOff } from "lucide-react";
import { signIn } from "./actions";
// One form for every role: after sign-in, /workspace opens the student or
// placement officer workspace that the account is authorised for.
export function LoginForm() {
  const [state, action, pending] = useActionState(signIn, { error: "" });
  const [reveal, setReveal] = useState(false);
  return (
    <form action={action} className="erp-form" aria-busy={pending}>
      <label htmlFor="email">University email</label>
      <input
        id="email"
        name="email"
        type="email"
        autoComplete="username"
        required
        maxLength={254}
        placeholder="you@university.edu"
      />
      <label htmlFor="password">Password</label>
      <div className="ax-password">
        <input
          id="password"
          name="password"
          type={reveal ? "text" : "password"}
          autoComplete="current-password"
          required
          maxLength={256}
        />
        <button
          type="button"
          className="ax-reveal"
          onClick={() => setReveal((v) => !v)}
          aria-label={reveal ? "Hide password" : "Show password"}
          aria-pressed={reveal}
        >
          {reveal ? <EyeOff size={18} strokeWidth={1.5} /> : <Eye size={18} strokeWidth={1.5} />}
        </button>
      </div>
      <Link href="/forgot-password" className="erp-forgot">
        Forgot password?
      </Link>
      <p className="erp-form-error" role="alert">
        {state.error}
      </p>
      <button className="erp-primary ax-submit" disabled={pending} data-pending={pending || undefined}>
        <span>{pending ? "Signing in" : "Sign in"}</span>
        {pending ? <i className="ax-spinner" aria-hidden="true" /> : <ArrowRight size={18} strokeWidth={1.75} aria-hidden="true" />}
      </button>
      <p className="erp-muted">
        Students and placement officers sign in here. You&apos;ll go straight
        to the workspace your account has access to.
      </p>
    </form>
  );
}
