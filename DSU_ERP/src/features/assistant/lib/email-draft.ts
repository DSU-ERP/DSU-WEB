/**
 * What a failed "Approve and send" means for the recorded draft.
 *
 * The server consumes a draft exactly once (proposal.claim) before it talks
 * to the mail provider, and it deliberately uses a fresh claim key per call,
 * so the browser cannot make a confirm idempotent with its own request id.
 * Only failures that are known to happen before the claim leave the draft
 * usable: a sign-in/permission rejection or the per-officer rate limit.
 * Anything else (a timeout, a dropped connection, a provider failure) may have
 * sent the email, so the draft is spent and must not be retried or cancelled.
 */
export function confirmFailure(status: number): "retry" | "spent" {
  return status === 401 || status === 403 || status === 429 ? "retry" : "spent";
}
