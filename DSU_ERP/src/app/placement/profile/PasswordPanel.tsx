"use client";
import { useActionState } from "react";
import { changePassword, emailResetLink, type PasswordState } from "./actions";
import { PasswordInput } from "@/shared/forms/PasswordInput";

const empty: PasswordState = { error: "", success: "" };

/** Profile: change the password (needs the current one) or get a reset link by email. */
export function PasswordPanel({ email }: { email: string | null }) {
  const [state, action, pending] = useActionState(changePassword, empty);
  const [mail, sendMail, sending] = useActionState(emailResetLink, empty);
  return (
    <section className="erp-panel" aria-labelledby="profile-password">
      <h2 id="profile-password">Password</h2>
      <form action={action} className="erp-form" key={state.success}>
        <label htmlFor="current">Current password</label>
        <PasswordInput id="current" name="current" autoComplete="current-password" required maxLength={256} />
        <label htmlFor="password">New password (at least 12 characters)</label>
        <PasswordInput id="password" name="password" autoComplete="new-password" required minLength={12} maxLength={256} />
        <label htmlFor="confirm">Confirm new password</label>
        <PasswordInput id="confirm" name="confirm" autoComplete="new-password" required minLength={12} maxLength={256} />
        {state.error && <p className="erp-form-error" role="alert">{state.error}</p>}
        {state.success && <p className="cp-success" role="status">{state.success}</p>}
        <button className="erp-primary" disabled={pending}>{pending ? "Changing…" : "Change password"}</button>
      </form>
      <form action={sendMail} className="erp-form">
        <p className="erp-muted pf-small">
          Forgot your current password? We can email a reset link{email ? ` to ${email}` : ""}.
        </p>
        {mail.error && <p className="erp-form-error" role="alert">{mail.error}</p>}
        {mail.success && <p className="cp-success" role="status">{mail.success}</p>}
        <button className="erp-secondary" disabled={sending}>{sending ? "Sending…" : "Email me a reset link"}</button>
      </form>
    </section>
  );
}
