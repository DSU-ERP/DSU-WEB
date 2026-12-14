"use server";
import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import { supabaseServer } from "@/shared/auth/supabase";
import { authConfiguration } from "@/shared/config/env";
import { siteOrigin } from "@/shared/config/site";
import { officerSession } from "@/features/placement/lib/server";

export type PasswordState = { error: string; success: string };

/** Checks a password for an email without touching the signed-in session's cookies. */
async function passwordMatches(email: string, password: string) {
  const { url, key } = authConfiguration();
  const probe = createServerClient(url, key, { cookies: { getAll: () => [], setAll: () => {} } });
  const { error } = await probe.auth.signInWithPassword({ email, password });
  return !error;
}

/** Changes the signed-in officer's password after confirming the current one. */
export async function changePassword(_previous: PasswordState, form: FormData): Promise<PasswordState> {
  await officerSession();
  const current = String(form.get("current") || "");
  const password = String(form.get("password") || "");
  if (!current) return { error: "Enter your current password.", success: "" };
  if (password.length < 12 || password.length > 256) return { error: "Use a new password of at least 12 characters.", success: "" };
  if (password !== form.get("confirm")) return { error: "The new passwords do not match.", success: "" };
  if (password === current) return { error: "Choose a password different from your current one.", success: "" };
  try {
    const client = await supabaseServer();
    const { data } = await client.auth.getUser();
    const email = data.user?.email;
    if (!email) return { error: "Your session has ended. Sign in again.", success: "" };
    if (!(await passwordMatches(email, current))) return { error: "Your current password is not correct.", success: "" };
    const { error } = await client.auth.updateUser({ password });
    if (error) return { error: "The password could not be changed. Choose a different password and try again.", success: "" };
  } catch {
    return { error: "Changing passwords is temporarily unavailable. Please try again.", success: "" };
  }
  return { error: "", success: "Your password has been changed. Use the new one next time you sign in." };
}

/** Emails the signed-in officer a reset link (for when they do not remember the current password). */
export async function emailResetLink(_previous: PasswordState): Promise<PasswordState> {
  await officerSession();
  try {
    const client = await supabaseServer();
    const { data } = await client.auth.getUser();
    const email = data.user?.email;
    if (!email) return { error: "Your session has ended. Sign in again.", success: "" };
    // Same marker as the sign-in page's "Forgot password?": the link opens the new-password page.
    (await cookies()).set("dsu-password-reset", "1", {
      httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: 60 * 60,
    });
    const { error } = await client.auth.resetPasswordForEmail(email, { redirectTo: `${siteOrigin()}/auth/confirm` });
    if (error && (error as { status?: number }).status === 429)
      return { error: "Too many reset emails. Please wait a minute and try again.", success: "" };
    if (error) return { error: "The reset email could not be sent. Please try again.", success: "" };
    return { error: "", success: `A reset link is on its way to ${email}. Open it in this browser within an hour.` };
  } catch {
    return { error: "Password reset is temporarily unavailable. Please try again.", success: "" };
  }
}
