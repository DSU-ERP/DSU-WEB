import type { Metadata } from "next";
import Link from "next/link";
import { AuthShell } from "./login/AuthShell";
import "./workspace.css";

export const metadata: Metadata = { title: "Page not found · DSU" };

/** Every address that matches no page, and every notFound() without its own page. */
export default function NotFound() {
  return (
    <AuthShell headline={<>Page<br /><span>not found.</span></>}>
      <p className="erp-eyebrow">Error 404</p>
      <h2>We could not find this page.</h2>
      <p className="erp-muted">The link may be old or mistyped, or the page may have been removed.</p>
      <div className="ax-lost">
        {/* /workspace opens the signed-in person's own home, or asks them to sign in. */}
        <Link href="/workspace" className="erp-primary">Go to my workspace</Link>
        <Link href="/" className="erp-secondary">DSU home page</Link>
      </div>
    </AuthShell>
  );
}
