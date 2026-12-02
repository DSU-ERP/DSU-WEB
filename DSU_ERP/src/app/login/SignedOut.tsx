/** Shown on /login after sign-out: a check drawn in green, then the line. */
export function SignedOut() {
  return (
    <div className="ax-signedout" role="status">
      <svg viewBox="0 0 40 40" width="40" height="40" aria-hidden="true">
        <circle className="ax-signedout-ring" cx="20" cy="20" r="18" />
        <path className="ax-signedout-tick" d="M12.5 20.5l5 5 10-11" />
      </svg>
      <div>
        <b>You are signed out</b>
        <span>Your session on this device has ended.</span>
      </div>
    </div>
  );
}
