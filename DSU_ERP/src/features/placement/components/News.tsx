"use client";
import { useEffect, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ArrowUpRight, History, LoaderCircle, Newspaper, RefreshCw } from "lucide-react";
import { refreshNews } from "@/app/placement/news/actions";
import type { NewsItem, NewsState } from "@/features/placement/lib/server";

const CATEGORY: Record<string, string> = {
  job: "Job", internship: "Internship", hackathon: "Hackathon", coding_contest: "Coding contest",
  fellowship: "Fellowship", scholarship: "Scholarship", program: "Program", other: "Other",
};
const PLURAL: Record<string, string> = {
  job: "Jobs", internship: "Internships", hackathon: "Hackathons", coding_contest: "Coding contests",
  fellowship: "Fellowships", scholarship: "Scholarships", program: "Programs", other: "Other",
};
const MODE: Record<string, string> = { online: "Online", onsite: "On site", hybrid: "Hybrid" };

const when = (iso: string) =>
  new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }).format(new Date(iso));
const day = (date: string) =>
  new Intl.DateTimeFormat("en-IN", { timeZone: "UTC", day: "numeric", month: "short", year: "numeric" }).format(new Date(`${date}T00:00:00Z`));
const host = (url: string) => { try { return new URL(url).hostname.replace(/^www\./, ""); } catch { return url; } };
const daysLeft = (date: string) => {
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
  return Math.round((Date.parse(`${date}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86400000);
};

export function PlacementNews({ state }: { state: NewsState }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  const [filter, setFilter] = useState("all");
  const { report, running, lastError, configured, history = [], latestId = null } = state;
  // An earlier report is open (chosen from the list of saved reports).
  const older = Boolean(report && latestId && report.id !== latestId);
  const open = (id: string | null) => router.push(id && id !== latestId ? `/placement/news?report=${id}` : "/placement/news", { scroll: false });
  const busy = pending || Boolean(running);

  // While a report is being made, check every few seconds until it is ready.
  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => router.refresh(), 4000);
    return () => clearInterval(id);
  }, [running, router]);

  const items = report?.items ?? [];
  const counts = useMemo(() => {
    const c = new Map<string, number>();
    for (const i of items) c.set(i.category, (c.get(i.category) ?? 0) + 1);
    return [...c.entries()].sort((a, b) => b[1] - a[1]);
  }, [items]);
  const shown = filter === "all" ? items : items.filter((i) => i.category === filter);

  const refresh = () =>
    start(async () => {
      setError("");
      const result = await refreshNews();
      if (result.error) setError(result.error);
      // The new report opens when it is ready; earlier ones stay in the list.
      if (older) open(null);
      else router.refresh();
    });

  return (
    <>
      <div className="po-heading">
        <div>
          <h1>News</h1>
          <p className="erp-muted">
            Open jobs, internships, hackathons and coding contests for engineering students, found on the web by AI.
          </p>
        </div>
        <div className="po-actions">
          <button type="button" className="erp-primary po-news-refresh" onClick={refresh} disabled={busy || !configured}>
            {busy ? <LoaderCircle size={15} aria-hidden="true" className="po-news-spin" /> : <RefreshCw size={15} aria-hidden="true" />}
            {busy ? "Searching the web…" : "Refresh now"}
          </button>
        </div>
      </div>

      <div className="po-news-status" role="status" aria-live="polite">
        {running ? (
          <p>Making a new report. This takes about a minute; the page updates by itself.</p>
        ) : null}
        {error || (!running && lastError) ? <p className="po-news-error">{error || `Last refresh failed: ${lastError}`}</p> : null}
        {!configured ? <p className="po-news-error">The AI model is not set up on this server, so News cannot search.</p> : null}
      </div>

      {report ? (
        <>
          <div className="po-news-meta">
            {history.length > 1 && (
              <label className="po-news-history">
                <History size={15} aria-hidden="true" />
                <span>Report</span>
                <select value={report.id} onChange={(e) => open(e.currentTarget.value)} aria-label="Choose a saved report">
                  {history.map((h) => (
                    <option key={h.id} value={h.id}>
                      {h.id === latestId ? "Latest · " : ""}
                      {h.kind === "daily" ? "Daily report" : "Refreshed"} · {when(h.finished_at)} · {h.items} {h.items === 1 ? "item" : "items"}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {older && (
              <p className="po-news-older" role="status">
                You are viewing an earlier report.{" "}
                <button type="button" className="po-news-latest" onClick={() => open(null)}>
                  Show the latest
                </button>
              </p>
            )}
            <p>
              <strong>{report.summary}</strong>
            </p>
            <p className="erp-muted">
              {report.kind === "daily" ? "Daily report" : "Refreshed"} · updated {when(report.finished_at ?? report.started_at)} · a new report is made every morning at 7:00; earlier reports stay available above
            </p>
          </div>

          {counts.length > 1 && (
            <div className="po-news-filters" role="group" aria-label="Filter by type">
              <button type="button" aria-pressed={filter === "all"} onClick={() => setFilter("all")}>
                All <span>{items.length}</span>
              </button>
              {counts.map(([c, n]) => (
                <button key={c} type="button" aria-pressed={filter === c} onClick={() => setFilter(c)}>
                  {PLURAL[c] ?? c} <span>{n}</span>
                </button>
              ))}
            </div>
          )}

          {shown.length ? (
            <ol className="po-news-list">
              {shown.map((item) => <NewsRow key={item.url} item={item} />)}
            </ol>
          ) : (
            <Empty title="Nothing found this time" detail="No open opportunity with a verified link came back. Refresh to search again." />
          )}

          <p className="po-note">
            AI-compiled from live web search. Links come only from pages the search returned, but dates, eligibility and prizes can change: open the site and check before sharing with students.
          </p>
          {report.sources.length > 0 && (
            <details className="po-news-sources">
              <summary>Pages searched ({report.sources.length})</summary>
              <ul>
                {report.sources.map((s) => (
                  <li key={s.url}>
                    <a href={s.url} target="_blank" rel="noopener noreferrer nofollow">{s.title}</a> <span className="erp-muted">{host(s.url)}</span>
                  </li>
                ))}
              </ul>
            </details>
          )}
        </>
      ) : !running ? (
        <Empty title="No report yet" detail="The first report is made automatically at 7:00 each morning. Press Refresh now to make one immediately." />
      ) : null}
    </>
  );
}

function NewsRow({ item }: { item: NewsItem }) {
  const left = item.deadline ? daysLeft(item.deadline) : null;
  const facts = [item.organizer, item.location, MODE[item.mode]].filter(Boolean);
  return (
    <li className="po-news-item">
      <div className="po-news-main">
        <span className={`po-news-kind po-news-kind-${item.category}`}>{CATEGORY[item.category] ?? "Other"}</span>
        <h2>
          <a href={item.url} target="_blank" rel="noopener noreferrer nofollow">
            {item.title}
            <ArrowUpRight size={15} aria-hidden="true" />
            <span className="sr-only"> (opens in a new tab)</span>
          </a>
        </h2>
        {facts.length > 0 && <p className="po-news-facts">{facts.join(" · ")}</p>}
        {item.summary && <p>{item.summary}</p>}
        {item.eligibility && <p className="po-news-facts">Eligibility: {item.eligibility}</p>}
        <p className="po-news-host">{host(item.url)}</p>
      </div>
      <div className="po-news-deadline">
        {item.deadline ? (
          <>
            <span>Closes</span>
            <strong>{day(item.deadline)}</strong>
            {left !== null && left <= 7 && <em>{left <= 0 ? "Today" : `${left} day${left === 1 ? "" : "s"} left`}</em>}
          </>
        ) : (
          <span>No deadline listed</span>
        )}
      </div>
    </li>
  );
}

function Empty({ title, detail }: { title: string; detail: string }) {
  return (
    <div className="po-news-empty">
      <Newspaper size={22} aria-hidden="true" />
      <h2>{title}</h2>
      <p className="erp-muted">{detail}</p>
    </div>
  );
}
