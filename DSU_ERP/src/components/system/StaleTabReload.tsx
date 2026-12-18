"use client";
import { useEffect, useState } from "react";

const MARK = "dsu-updated-reload";

/**
 * After a new version of the site is deployed, a tab opened earlier still has
 * the old form actions, and the server answers them with
 * "x-nextjs-action-not-found". Instead of an error, reload the page once (the
 * fresh page has the new actions) and ask the person to try again.
 */
export function StaleTabReload() {
  const [notice, setNotice] = useState(false);
  useEffect(() => {
    try {
      if (sessionStorage.getItem(MARK)) {
        sessionStorage.removeItem(MARK);
        setNotice(true);
        window.setTimeout(() => setNotice(false), 8000);
      }
    } catch {}
    const original = window.fetch;
    const patched: typeof window.fetch = async (...args) => {
      const response = await original(...args);
      if (response.headers.get("x-nextjs-action-not-found")) {
        let recent = false;
        try {
          // At most one automatic reload a minute, so a real fault can never loop.
          const last = Number(localStorage.getItem(MARK) || 0);
          recent = Date.now() - last < 60_000;
          if (!recent) {
            localStorage.setItem(MARK, String(Date.now()));
            sessionStorage.setItem(MARK, "1");
          }
        } catch {}
        if (!recent) window.location.reload();
      }
      return response;
    };
    window.fetch = patched;
    return () => {
      if (window.fetch === patched) window.fetch = original;
    };
  }, []);
  if (!notice) return null;
  return (
    <div className="erp-updated-notice" role="status">
      The site was just updated, so this page was refreshed. Please try that again.
      <button type="button" onClick={() => setNotice(false)} aria-label="Dismiss">×</button>
    </div>
  );
}
