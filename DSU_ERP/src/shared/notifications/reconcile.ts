import type { NotificationItem, NotificationList } from "./types";

/**
 * Optimistic "mark as read" bookkeeping. An item being marked is hidden at
 * once; a poll must not bring it back while the mark is in flight, nor
 * afterwards if that poll started before the mark was stored. A failed mark
 * restores only that item, so newer poll data and other removals survive.
 */
export const noticeKey = (item: Pick<NotificationItem, "id" | "source">) => `${item.source}-${item.id}`;

/**
 * Hidden items by key: `null` while the mark is in flight, otherwise the
 * number of the newest poll that had started when the mark was stored.
 */
export type Hidden = Map<string, number | null>;

/** Remove rows by key; the unread count drops by the number removed. */
export function hideRows(list: NotificationList, keys: ReadonlySet<string>): NotificationList {
  const rows = list.rows.filter((row) => !keys.has(noticeKey(row)));
  const removed = list.rows.length - rows.length;
  return removed ? { ...list, rows, unread: Math.max(0, list.unread - removed) } : list;
}

/** Put back items whose mark failed, newest first, unless already present. */
export function restoreRows(list: NotificationList, items: NotificationItem[]): NotificationList {
  const present = new Set(list.rows.map(noticeKey));
  const missing = items.filter((item) => !present.has(noticeKey(item)));
  if (!missing.length) return list;
  const rows = [...list.rows, ...missing].sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
  return { ...list, rows, unread: list.unread + missing.length };
}

/**
 * Apply a poll that started as poll number `poll`. Items still hidden for
 * it are filtered out; marks the poll already reflects are forgotten.
 */
export function applyPoll(fresh: NotificationList, hidden: Hidden, poll: number): { list: NotificationList; forget: string[] } {
  const keep = new Set<string>();
  const forget: string[] = [];
  for (const [key, storedAt] of hidden) {
    if (storedAt === null || poll <= storedAt) keep.add(key);
    else forget.push(key);
  }
  return { list: hideRows(fresh, keep), forget };
}
