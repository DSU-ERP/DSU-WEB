import { NextRequest, NextResponse } from "next/server";
import { supabaseServer } from "@/shared/auth/supabase";
import { siteOrigin } from "@/shared/config/site";
import type { EmailOtpType } from "@supabase/supabase-js";
// Links in the auth emails carry token_hash and the link's type, so they work
// on any device (unlike ?code=, which only works in the browser that asked).
const TYPES: EmailOtpType[] = ["signup", "invite", "magiclink", "recovery", "email_change", "email"];
function confirmationRedirect(path: string, origin: string) {
  const response = NextResponse.redirect(new URL(path, origin));
  response.headers.set("Cache-Control", "private, no-store");
  response.headers.set("Referrer-Policy", "no-referrer");
  return response;
}
export async function GET(request: NextRequest) {
  const origin = siteOrigin(),
    code = request.nextUrl.searchParams.get("code"),
    hash = request.nextUrl.searchParams.get("token_hash"),
    asked = request.nextUrl.searchParams.get("type") as EmailOtpType | null,
    type: EmailOtpType = asked && TYPES.includes(asked) ? asked : "email";
  try {
    const client = await supabaseServer();
    const result = code
      ? await client.auth.exchangeCodeForSession(code)
      : hash
        ? await client.auth.verifyOtp({ token_hash: hash, type })
        : null;
    if (result && !result.error) {
      // A password reset link (from any device), or one requested in this browser, opens the new-password page.
      if (type === "recovery" || request.cookies.get("dsu-password-reset")?.value === "1")
        return confirmationRedirect("/reset-password", origin);
      // A company contact who signed up from an invitation in this browser
      // returns to it. The token shape is checked, so this is not an open redirect.
      const invite = request.cookies.get("dsu-company-invite")?.value || "";
      if (/^[A-Za-z0-9_-]{40,64}$/.test(invite))
        return confirmationRedirect(`/join/company?token=${encodeURIComponent(invite)}`, origin);
      return confirmationRedirect("/workspace?portal=student", origin);
    }
  } catch {}
  return confirmationRedirect("/sign-up?verification=failed", origin);
}
