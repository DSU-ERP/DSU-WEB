import { formatDate } from "../../../shared/dates/format";
// "Reply by 24/12/2026 (in 3 days)"; urgent when two days or fewer remain.
export function replyByText(respondBy: string | null | undefined, today = new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 10)) {
  if (!respondBy) return null;
  const day = respondBy.slice(0, 10);
  const left = Math.round((Date.parse(day) - Date.parse(today)) / 86400e3);
  if (!Number.isFinite(left)) return null;
  const date = formatDate(day);
  const when = left < 0 ? "the date has passed" : left === 0 ? "today is the last day" : left === 1 ? "tomorrow" : `in ${left} days`;
  return { text: `Reply by ${date} (${when})`, urgent: left <= 2, left };
}

// Offer statuses in plain words.
export const OFFER_STATUS: Record<string, string> = {
  offered: "Awaiting your reply",
  accepted: "Accepted",
  declined: "Declined",
  revoked: "Revoked",
  released: "Released",
  expired: "Expired",
};
