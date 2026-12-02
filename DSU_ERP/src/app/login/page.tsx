import Link from "next/link";
import { LoginForm } from "./LoginForm";
import { redirect } from "next/navigation";
import { userSession } from "@/shared/auth/session";
import { CampusError } from "@/shared/http/errors";
import { workspaceDestination } from "@/shared/auth/portal";
import { AuthShell } from "./AuthShell";
import { SignedOut } from "./SignedOut";
import "../workspace.css";
export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ expired?: string; signed_out?: string }>;
}) {
  const query = await searchParams;
  // After the backend rejected the session, show the form instead of
  // redirecting back to /workspace (which would loop).
  const expired = query.expired === "1";
  const signedOut = query.signed_out === "1";
  let signedIn = false;
  if (!expired) {
    try {
      await userSession();
      signedIn = true;
    } catch (error) {
      if (!(error instanceof CampusError && error.status === 401)) throw error;
    }
  }
  // Without a portal, /workspace opens the home that the account's role allows.
  if (signedIn) redirect(workspaceDestination(null));
  return (
    <AuthShell>
      <Link href="/" className="erp-back">
        ← Back to campus
      </Link>
      {signedOut && <SignedOut />}
      <p className="erp-eyebrow">Sign in</p>
      <h2>{signedOut ? "See you soon." : "Welcome back."}</h2>
      <p className="erp-muted">
        Your preparation, placements and campus opportunities in one
        workspace.
      </p>
      {expired && (
        <p className="erp-form-error ax-banner" role="alert">
          Your session could not be verified. Please sign in again.
        </p>
      )}
      <LoginForm />
      <Link className="ax-switch" href="/sign-up">
        New student? <b>Create an account</b>
      </Link>
    </AuthShell>
  );
}
