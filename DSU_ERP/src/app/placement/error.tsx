"use client";
import { BUSY_DIGEST } from "@/shared/http/errors";
export default function ErrorView({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  if (error.digest === BUSY_DIGEST)
    return (
      <section className="erp-panel" role="status">
        <h1>Please wait a moment.</h1>
        <p className="erp-muted">Too many requests were made in a short time. Try again in a minute.</p>
        <button className="erp-primary" onClick={() => retry()}>
          Try again
        </button>
      </section>
    );
  return (
    <section className="erp-panel">
      <h1>Unable to load this section.</h1>
      <p className="erp-muted">
        Please try again. If the problem continues, contact your campus
        administrator.
      </p>
      <button className="erp-primary" onClick={() => retry()}>
        Try again
      </button>
    </section>
  );
}
