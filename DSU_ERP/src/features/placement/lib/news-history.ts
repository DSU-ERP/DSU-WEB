/** How many days of saved reports the News picker lists. */
export const REPORT_DAYS = 7;

/**
 * The reports the News picker lists: the past week only, so the list stops
 * growing every day. Older reports are not deleted, and everything they found
 * that is still open stays under "All open opportunities". The latest report and
 * the one on screen are always kept, even when they are older than a week.
 */
export function recentReports<T extends { id: string; finished_at: string | null }>(
  history: T[],
  keep: (string | null | undefined)[],
  now = Date.now(),
  days = REPORT_DAYS,
): T[] {
  const since = now - days * 86_400_000;
  return history.filter((h) => {
    if (keep.includes(h.id)) return true;
    const at = h.finished_at ? Date.parse(h.finished_at) : NaN;
    return Number.isFinite(at) && at >= since;
  });
}
