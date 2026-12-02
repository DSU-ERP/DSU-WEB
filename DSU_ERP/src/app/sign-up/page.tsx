import Link from "next/link";
import { SignUpForm } from "./SignUpForm";
import { AuthShell } from "../login/AuthShell";
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ verification?: string }>;
}) {
  const failed = (await searchParams).verification === "failed";
  return (
    <AuthShell headline={<>Your next chapter<br /><span>starts here.</span></>}>
      <Link href="/" className="erp-back">
        ← Back to campus
      </Link>
      <p className="st-eyebrow">New student</p>
      <h1>Create your account</h1>
      <p className="st-muted">
        Verify your email, then complete five steps: profile, education,
        interests, career goals and review. Details already held against your
        email will be filled in automatically.
      </p>
      {failed && (
        <p className="st-error ax-banner" role="alert">
          This confirmation link has expired or could not be verified. Sign in
          if you already confirmed your email, or request a new confirmation
          below.
        </p>
      )}
      <SignUpForm />
      <Link className="ax-switch" href="/login">
        Already have an account? <b>Sign in</b>
      </Link>
    </AuthShell>
  );
}
