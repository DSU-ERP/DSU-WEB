"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Bell, Check, CheckCheck } from "lucide-react";
import { listNotifications, readAllNotifications, readNotification } from "@/shared/notifications/actions";
import { noticeTime, safeHref, type NotificationItem, type NotificationList } from "./types";
import { applyPoll, hideRows, noticeKey, restoreRows, type Hidden } from "./reconcile";

const POLL_MS = 60000;

/**
 * Unread notifications for the signed-in account. Refreshes every minute
 * while the tab is visible. Marking an item as read removes it at once and
 * restores only that item if the server rejects the change (see reconcile).
 */
function useNotifications(initial: NotificationList | null, eager: boolean) {
  const [list, setList] = useState<NotificationList | null>(initial);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(!initial && eager);
  const busy = useRef(false);
  // Items being (or just) marked read, and the number of the latest poll.
  const hidden = useRef<Hidden>(new Map());
  const polls = useRef(0);
  const refresh = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    const poll = ++polls.current;
    try {
      const result = await listNotifications();
      if (result.ok) {
        const { list: next, forget } = applyPoll(result.data, hidden.current, poll);
        for (const key of forget) hidden.current.delete(key);
        setList(next);
        setError("");
      } else setError(result.error);
    } catch {
      setError("Notifications could not be loaded. Check your connection.");
    } finally {
      busy.current = false;
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    if (eager && !initial) void refresh();
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void refresh();
    }, POLL_MS);
    const onVisible = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [eager, initial, refresh]);
  /** Hide items now, then keep or restore each one by the server's answer. */
  const mark = async (items: NotificationItem[], write: () => Promise<{ ok: boolean; error?: string }>) => {
    const keys = new Set(items.map(noticeKey));
    for (const key of keys) hidden.current.set(key, null);
    setList((current) => (current ? hideRows(current, keys) : current));
    let failure = "";
    try {
      const result = await write();
      if (!result.ok) failure = result.error || "The notification could not be updated.";
    } catch {
      failure = "The notification could not be updated. Check your connection.";
    }
    if (failure) {
      for (const key of keys) hidden.current.delete(key);
      setList((current) => (current ? restoreRows(current, items) : current));
      setError(failure);
      return false;
    }
    // Stored: a poll that started before now may still include these.
    for (const key of keys) if (hidden.current.has(key)) hidden.current.set(key, polls.current);
    return true;
  };
  const markRead = async (item: NotificationItem) => {
    await mark([item], () => readNotification(item.id, item.source));
  };
  const markAll = async () => {
    const items = list?.rows ?? [];
    setList((current) => (current ? { ...current, unread: 0 } : current));
    await mark(items, readAllNotifications);
    // Read-all also covers items not loaded here: take the server's count.
    void refresh();
  };
  return { list, error, loading, refresh, markRead, markAll };
}

function Items({ rows, onRead, onNavigate }: { rows: NotificationItem[]; onRead: (item: NotificationItem) => void; onNavigate?: () => void }) {
  return (
    <ul className="dsu-notices-list">
      {rows.map((item) => {
        const href = safeHref(item.href);
        return (
          <li key={`${item.source}-${item.id}`}>
            <div className="dsu-notice-text">
              {href ? (
                <Link href={href} onClick={onNavigate}>
                  {item.title}
                </Link>
              ) : (
                <strong>{item.title}</strong>
              )}
              {item.body && <p>{item.body}</p>}
              <time dateTime={item.created_at}>{noticeTime(item.created_at)}</time>
            </div>
            <button type="button" className="dsu-notice-read" onClick={() => onRead(item)} aria-label={`Mark "${item.title}" as read`}>
              <Check size={14} aria-hidden="true" />
              <span>Mark as read</span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

/** The dashboard "Notifications" column. */
export function NotificationsPanel({
  initial,
  title = "Notifications",
  empty = "You are all caught up. New notifications will appear here.",
  className = "",
}: {
  initial: NotificationList | null;
  title?: string;
  empty?: string;
  className?: string;
}) {
  const { list, error, loading, refresh, markRead, markAll } = useNotifications(initial, true);
  const rows = list?.rows ?? [];
  return (
    <section className={`dsu-notices ${className}`} aria-labelledby="dsu-notices-title" aria-busy={loading || undefined}>
      <header>
        <h2 id="dsu-notices-title">
          {title}
          {list && list.unread > 0 && <span className="dsu-notices-count">{list.unread}</span>}
        </h2>
        {rows.length > 1 && (
          <button type="button" className="dsu-notices-all" onClick={() => void markAll()}>
            <CheckCheck size={14} aria-hidden="true" />
            Mark all as read
          </button>
        )}
      </header>
      {loading ? (
        <p className="dsu-notices-quiet" role="status">Loading notifications…</p>
      ) : error && !rows.length ? (
        <p className="dsu-notices-quiet" role="alert">
          {error}{" "}
          <button type="button" className="dsu-notices-retry" onClick={() => void refresh()}>
            Try again
          </button>
        </p>
      ) : rows.length ? (
        <>
          {error && <p className="dsu-notices-error" role="alert">{error}</p>}
          <Items rows={rows} onRead={(item) => void markRead(item)} />
          {list && list.unread > rows.length && (
            <p className="dsu-notices-quiet">Showing the latest {rows.length} of {list.unread}.</p>
          )}
        </>
      ) : (
        <p className="dsu-notices-quiet">{empty}</p>
      )}
    </section>
  );
}

/** Top-bar bell with the unread count and the same list. */
export function NotificationBell({ className = "", popoverClassName = "" }: { className?: string; popoverClassName?: string }) {
  const { list, error, loading, refresh, markRead, markAll } = useNotifications(null, true);
  const details = useRef<HTMLDetailsElement>(null);
  const [open, setOpen] = useState(false);
  const rows = list?.rows ?? [];
  const unread = list?.unread ?? 0;
  // While open, a click or tap anywhere outside the bell, or Escape, closes it.
  useEffect(() => {
    if (!open) return;
    const close = () => details.current?.removeAttribute("open");
    const onPointer = (event: PointerEvent) => {
      if (details.current && !details.current.contains(event.target as Node)) close();
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      close();
      details.current?.querySelector("summary")?.focus();
    };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);
  return (
    <details
      ref={details}
      className={`dsu-bell ${className}`}
      onToggle={(event) => {
        const isOpen = event.currentTarget.open;
        setOpen(isOpen);
        if (isOpen) void refresh();
      }}
    >
      <summary aria-label={unread ? `Notifications, ${unread} unread` : "Notifications"}>
        <Bell size={18} aria-hidden="true" />
        {unread > 0 && <span className="dsu-bell-count" aria-hidden="true">{unread > 99 ? "99+" : unread}</span>}
      </summary>
      <div className={`dsu-bell-popover ${popoverClassName}`}>
        <div className="dsu-bell-heading">
          <h3>Notifications</h3>
          {rows.length > 1 && (
            <button type="button" className="dsu-notices-all" onClick={() => void markAll()}>
              <CheckCheck size={14} aria-hidden="true" />
              Mark all as read
            </button>
          )}
        </div>
        {loading && !list ? (
          <p className="dsu-notices-quiet" role="status">Loading notifications…</p>
        ) : error && !rows.length ? (
          <p className="dsu-notices-quiet" role="alert">{error}</p>
        ) : rows.length ? (
          <Items rows={rows} onRead={(item) => void markRead(item)} onNavigate={() => details.current?.removeAttribute("open")} />
        ) : (
          <p className="dsu-notices-quiet">You are all caught up.</p>
        )}
      </div>
    </details>
  );
}
