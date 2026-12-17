"use client";
import { useState } from "react";
import Link from "next/link";
import { Copy, Mail } from "lucide-react";
import { inviteNewCompany } from "@/app/placement/company-actions";

type Sent = { link: string; email: string; expiresAt: string; emailed: boolean; emailError?: string; companyId: string; company: string };

/**
 * Invite a new company to the company portal: its name and the recruiter's
 * contact. The company is added to Companies and the recruiter gets a one-time
 * link (emailed when mail is set up).
 */
export function InviteCompanyForm() {
  const [company, setCompany] = useState("");
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ text: string; existingId?: string } | null>(null);
  const [sent, setSent] = useState<Sent | null>(null);
  const [copied, setCopied] = useState(false);

  const send = async (event: React.FormEvent) => {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const result = await inviteNewCompany(company, email, name);
      if (!result.ok) return setError({ text: result.error, existingId: "existingId" in result ? result.existingId : undefined });
      setSent(result.data);
      setCompany(""); setEmail(""); setName(""); setCopied(false);
    } catch {
      setError({ text: "The invitation could not be created. Try again." });
    } finally {
      setBusy(false);
    }
  };
  const copy = async () => {
    if (!sent) return;
    try {
      await navigator.clipboard.writeText(sent.link);
      setCopied(true);
    } catch {
      setError({ text: "Copy failed. Select the link and copy it manually." });
    }
  };

  return (
    <section className="erp-panel cp-access" aria-labelledby="cp-invite-new">
      <h2 id="cp-invite-new">New company</h2>
      <p className="erp-muted">
        The company is added to Companies and its recruiter gets a one-time link to the company portal, where they can submit drive
        details, follow your review and see applicants you release. They never see other companies or students who have not applied.
      </p>
      <form className="cp-invite cp-invite-new" onSubmit={send}>
        <label>
          Company name
          <input required minLength={2} maxLength={200} value={company} onChange={(e) => setCompany(e.target.value)} placeholder="Acme Technologies" />
        </label>
        <label>
          Recruiter email
          <input type="email" required maxLength={320} value={email} onChange={(e) => setEmail(e.target.value)} placeholder="hr@company.com" />
        </label>
        <label>
          Recruiter name (optional)
          <input maxLength={200} value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <button className="erp-primary" disabled={busy} aria-busy={busy}>
          <Mail size={15} aria-hidden="true" /> {busy ? "Inviting…" : "Invite company"}
        </button>
      </form>
      {error && (
        <p className="erp-form-error" role="alert">
          {error.text}{" "}
          {error.existingId && <Link href={`/placement/companies/${error.existingId}`}>Open the company ↗</Link>}
        </p>
      )}
      {sent && (
        <div className="cp-invite-result" role="status">
          <p>
            <strong>{sent.company}</strong> was added to Companies.{" "}
            {sent.emailed
              ? `The invitation was emailed to ${sent.email}. You can also share this link directly.`
              : sent.emailError || `Share this link with ${sent.email}. Email sending is not configured on this server.`}{" "}
            It works once and expires on {new Date(sent.expiresAt).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium" })}.
            This is the only time the link is shown.
          </p>
          <div className="cp-copy">
            <input readOnly value={sent.link} aria-label="Invitation link" onFocus={(e) => e.currentTarget.select()} />
            <button type="button" className="erp-secondary" onClick={() => void copy()}>
              <Copy size={14} aria-hidden="true" /> {copied ? "Copied" : "Copy link"}
            </button>
          </div>
          <p>
            <Link href={`/placement/companies/${sent.companyId}`}>Open {sent.company}</Link> to add its details or see who has joined.
          </p>
        </div>
      )}
    </section>
  );
}
