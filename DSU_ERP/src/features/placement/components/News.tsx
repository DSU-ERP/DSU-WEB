"use client";
import { type ReactNode, useEffect, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ArrowUpRight, Check, EyeOff, History, LoaderCircle, Newspaper, Plus, RefreshCw, Search, X } from "lucide-react";
import { refreshNews, reviewNewsOpening, setNewsOpeningHidden } from "@/app/placement/news/actions";
import { NewsAdd } from "./NewsAdd";
import { recentReports, REPORT_DAYS } from "@/features/placement/lib/news-history";
import type { NewsItem, NewsOpening, NewsSource, NewsState } from "@/features/placement/lib/server";

const CATEGORY: Record<string, string> = {
  job: "Job", internship: "Internship", hackathon: "Hackathon", coding_contest: "Coding contest",
  fellowship: "Fellowship", scholarship: "Scholarship", program: "Program", other: "Other",
};
const PLURAL: Record<string, string> = {
  job: "Jobs", internship: "Internships", hackathon: "Hackathons", coding_contest: "Coding contests",
  fellowship: "Fellowships", scholarship: "Scholarships", program: "Programs", other: "Other",
};
const MODE: Record<string, string> = { online: "Online", onsite: "On site", hybrid: "Hybrid" };
const VIA: Partial<Record<NewsSource, string>> = {
  greenhouse: "Company careers page", lever: "Company careers page", ashby: "Company careers page",
  codeforces: "Codeforces", clist: "Contest calendar", adzuna: "Adzuna job ads", officer: "Added by an officer", email: "Company email",
};

const when = (iso: string) =>
  new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }).format(new Date(iso));
const day = (date: string) =>
  new Intl.DateTimeFormat("en-IN", { timeZone: "UTC", day: "numeric", month: "short", year: "numeric" }).format(new Date(`${date}T00:00:00Z`));
const host = (url: string) => { try { return new URL(url).hostname.replace(/^www\./, ""); } catch { return url; } };
const daysLeft = (date: string) => {
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
  return Math.round((Date.parse(`${date}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86400000);
};

// An opening first found within this many hours is marked New.
const NEW_HOURS = 24;
const isNew = (o: NewsOpening) => Date.now() - Date.parse(o.first_seen_at) < NEW_HOURS * 3600000;

/**
 * view "open": every opening still open, from all reports (the default).
 * view "report": one saved report, chosen from the list.
 */
export function PlacementNews({ state, view = "open" }: { state: NewsState; view?: "open" | "report" }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  const [filter, setFilter] = useState("all");
  const [adding, setAdding] = useState(false);
  const { report, running, lastError, configured, history = [], latestId = null } = state;
  // An older backend sends no openings: show reports only.
  const showOpen = view === "open" && Array.isArray(state.openings);
  // An earlier report is open (chosen from the list of saved reports).
  const older = !showOpen && Boolean(report && latestId && report.id !== latestId);
  // Only the past week of reports is listed; the rest stay saved.
  const listed = useMemo(() => recentReports(history, [latestId, report?.id]), [history, latestId, report?.id]);
  const open = (id: string | null) => router.push(id ? `/placement/news?report=${id}` : "/placement/news", { scroll: false });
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
      // New openings join the list when the run is ready; reports stay in the list.
      if (!showOpen) open(null);
      else router.refresh();
    });

  return (
    <>
      <div className="po-heading">
        <div>
          <h1>News</h1>
          <p className="erp-muted">
            Open jobs, internships, hackathons and coding contests for engineering students: from web search, recruiters' careers pages, contest calendars and what officers add.
          </p>
        </div>
        <div className="po-actions">
          {Array.isArray(state.openings) && (
            <button type="button" className="po-news-text-button po-news-add-open" onClick={() => setAdding((a) => !a)} aria-expanded={adding}>
              <Plus size={15} aria-hidden="true" /> Add opening
            </button>
          )}
          <button type="button" className="erp-primary po-news-refresh" onClick={refresh} disabled={busy || !configured}>
            {busy ? <LoaderCircle size={15} aria-hidden="true" className="po-news-spin" /> : <RefreshCw size={15} aria-hidden="true" />}
            {busy ? "Searching the web…" : "Search now"}
          </button>
        </div>
      </div>

      {adding && <NewsAdd inbox={state.inbox} onClose={() => setAdding(false)} onSaved={() => router.refresh()} />}

      <div className="po-news-status" role="status" aria-live="polite">
        {running ? (
          <p>Searching the web for new openings. This takes one to two minutes; the page updates by itself.</p>
        ) : null}
        {error || (!running && lastError) ? <p className="po-news-error">{error || `Last refresh failed: ${lastError}`}</p> : null}
        {!configured ? <p className="po-news-error">The AI model is not set up on this server, so News cannot search.</p> : null}
      </div>

      {(showOpen || history.length > 0) && (
        <label className="po-news-history">
          <History size={15} aria-hidden="true" />
          <span>Show</span>
          <select
            value={showOpen ? "open" : (report?.id ?? "open")}
            onChange={(e) => open(e.currentTarget.value === "open" ? null : e.currentTarget.value)}
            aria-label={`Show every open opportunity or one report from the past ${REPORT_DAYS} days`}
          >
            {Array.isArray(state.openings) && <option value="open">All open opportunities · {state.openings.filter((o) => !o.hidden).length}</option>}
            {listed.map((h) => (
              <option key={h.id} value={h.id}>
                {h.id === latestId ? "Latest report · " : ""}
                {h.kind === "daily" ? "Daily report" : "Search"} · {when(h.finished_at)} · {h.items} found
              </option>
            ))}
          </select>
        </label>
      )}

      {showOpen ? (
        <OpenNow openings={state.openings ?? []} updated={report?.finished_at ?? null} />
      ) : report ? (
        <>
          <div className="po-news-meta">
            <p className="po-news-older" role="status">
              You are viewing {older ? "an earlier" : "one"} report: only what that search found.{" "}
              {Array.isArray(state.openings) && (
                <button type="button" className="po-news-latest" onClick={() => open(null)}>
                  Show all open opportunities
                </button>
              )}
            </p>
            <p>
              <strong>{report.summary}</strong>
            </p>
            <p className="erp-muted">
              {report.kind === "daily" ? "Daily report" : "Search"} · {when(report.finished_at ?? report.started_at)}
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
            <Empty title="Nothing found this time" detail="No open opportunity with a verified link came back in this search." />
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
        <Empty title="No report yet" detail="The web is searched automatically at 7:00 each morning. Press Search now to search immediately." />
      ) : null}
    </>
  );
}

function NewsRow({ item, fresh = false, action, via }: {
  item: Omit<NewsItem, "url"> & { url: string | null }; fresh?: boolean; action?: ReactNode; via?: string;
}) {
  const left = item.deadline ? daysLeft(item.deadline) : null;
  const facts = [item.organizer, item.location, MODE[item.mode]].filter(Boolean);
  return (
    <li className="po-news-item">
      <div className="po-news-main">
        <span className={`po-news-kind po-news-kind-${item.category}`}>{CATEGORY[item.category] ?? "Other"}</span>
        {fresh && <span className="po-news-new">New</span>}
        <h2>
          {item.url ? (
            <a href={item.url} target="_blank" rel="noopener noreferrer nofollow">
              {item.title}
              <ArrowUpRight size={15} aria-hidden="true" />
              <span className="sr-only"> (opens in a new tab)</span>
            </a>
          ) : (
            item.title
          )}
        </h2>
        {facts.length > 0 && <p className="po-news-facts">{facts.join(" · ")}</p>}
        {item.summary && <p>{item.summary}</p>}
        {item.eligibility && <p className="po-news-facts">Eligibility: {item.eligibility}</p>}
        <p className="po-news-host">{[item.url ? host(item.url) : null, via].filter(Boolean).join(" · ")}</p>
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
        {action}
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

const CLOSING: Record<string, string> = { any: "Any deadline", "7": "Closing within 7 days", "30": "Closing within 30 days", none: "No deadline listed" };

/** Every opening still open, gathered from all reports, with filters and Hide. */
function OpenNow({ openings, updated }: { openings: NewsOpening[]; updated: string | null }) {
  const [category, setCategory] = useState("all");
  const [query, setQuery] = useState("");
  const [mode, setMode] = useState("any");
  const [closing, setClosing] = useState("any");
  const [onlyNew, setOnlyNew] = useState(false);
  const [showHidden, setShowHidden] = useState(false);
  // Hide/show changes made on this page, applied before the server confirms.
  const [hiddenNow, setHiddenNow] = useState<Record<string, boolean>>({});
  const [notice, setNotice] = useState<{ id: string; title: string; hidden: boolean } | null>(null);
  const [error, setError] = useState("");

  // Openings read from emails wait for an officer before they are listed.
  const [reviewed, setReviewed] = useState<Record<string, boolean>>({});
  const pending = openings.filter((o) => o.pending && !(o.id in reviewed));
  const all = useMemo(
    () => openings.filter((o) => !o.pending || reviewed[o.id] === true).map((o) => (o.id in hiddenNow ? { ...o, hidden: hiddenNow[o.id] } : o)),
    [openings, hiddenNow, reviewed],
  );
  const review = async (o: NewsOpening, approve: boolean) => {
    setError("");
    setReviewed((r) => ({ ...r, [o.id]: approve }));
    const result = await reviewNewsOpening(o.id, approve).catch(() => ({ error: "The change could not be saved. Try again." }));
    if (result.error) {
      setReviewed((r) => {
        const next = { ...r };
        delete next[o.id];
        return next;
      });
      setError(result.error);
    }
  };
  const visible = all.filter((o) => !o.hidden);
  const hiddenCount = all.length - visible.length;
  const newCount = visible.filter(isNew).length;
  const pool = showHidden ? all : visible;
  const counts = useMemo(() => {
    const c = new Map<string, number>();
    for (const o of pool) c.set(o.category, (c.get(o.category) ?? 0) + 1);
    return [...c.entries()].sort((a, b) => b[1] - a[1]);
  }, [pool]);

  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const shown = pool.filter((o) => {
    if (category !== "all" && o.category !== category) return false;
    if (mode !== "any" && o.mode !== mode) return false;
    if (onlyNew && !isNew(o)) return false;
    if (closing === "none" && o.deadline) return false;
    if ((closing === "7" || closing === "30") && (!o.deadline || daysLeft(o.deadline) > Number(closing))) return false;
    if (words.length) {
      const text = [o.title, o.organizer, o.location, o.eligibility, o.summary].join(" ").toLowerCase();
      if (!words.every((w) => text.includes(w))) return false;
    }
    return true;
  });

  const toggle = async (o: NewsOpening, hidden: boolean) => {
    setError("");
    setHiddenNow((h) => ({ ...h, [o.id]: hidden }));
    setNotice({ id: o.id, title: o.title, hidden });
    const result = await setNewsOpeningHidden(o.id, hidden).catch(() => ({ error: "The change could not be saved. Try again." }));
    if (result.error) {
      setHiddenNow((h) => ({ ...h, [o.id]: !hidden }));
      setNotice(null);
      setError(result.error);
    }
  };
  const filtered = category !== "all" || mode !== "any" || closing !== "any" || onlyNew || words.length > 0;
  const clear = () => { setCategory("all"); setMode("any"); setClosing("any"); setOnlyNew(false); setQuery(""); };

  return (
    <>
      <div className="po-news-meta">
        <p>
          <strong>
            {visible.length} open {visible.length === 1 ? "opportunity" : "opportunities"}
          </strong>
          {newCount > 0 && <> · {newCount} new in the last day</>}
        </p>
        <p className="erp-muted">
          Gathered from every search{updated ? `, last on ${when(updated)}` : ""}: web search (different fields and cities each time), the careers pages of companies that recruit from DSU, Codeforces contests, and openings officers add. An opening stays here until
          its deadline passes, or for {30} days after it was last found when it lists no deadline.
        </p>
      </div>

      {pending.length > 0 && (
        <section className="po-news-review" aria-label="Openings to review">
          <h2>To review <span>{pending.length}</span></h2>
          <p className="erp-muted">Read from forwarded company emails. Approve to list them, or reject.</p>
          <ol className="po-news-list">
            {pending.map((o) => (
              <NewsRow
                key={o.id}
                item={o}
                via={o.origin ? `From: ${o.origin}` : VIA.email}
                action={
                  <span className="po-news-review-actions">
                    <button type="button" className="po-news-hide" onClick={() => void review(o, true)} aria-label={`Approve: ${o.title}`}>
                      <Check size={13} aria-hidden="true" /> Approve
                    </button>
                    <button type="button" className="po-news-hide" onClick={() => void review(o, false)} aria-label={`Reject: ${o.title}`}>
                      <X size={13} aria-hidden="true" /> Reject
                    </button>
                  </span>
                }
              />
            ))}
          </ol>
        </section>
      )}

      {all.length > 0 && (
        <>
          {counts.length > 1 && (
            <div className="po-news-filters" role="group" aria-label="Filter by type">
              <button type="button" aria-pressed={category === "all"} onClick={() => setCategory("all")}>
                All <span>{pool.length}</span>
              </button>
              {counts.map(([c, n]) => (
                <button key={c} type="button" aria-pressed={category === c} onClick={() => setCategory(c)}>
                  {PLURAL[c] ?? c} <span>{n}</span>
                </button>
              ))}
            </div>
          )}
          <div className="po-news-tools">
            <label className="po-news-search">
              <Search size={15} aria-hidden="true" />
              <span className="sr-only">Search openings</span>
              <input type="search" value={query} onChange={(e) => setQuery(e.currentTarget.value)} placeholder="Search title, company, city, eligibility" />
            </label>
            <select value={mode} onChange={(e) => setMode(e.currentTarget.value)} aria-label="Mode">
              <option value="any">Any mode</option>
              <option value="online">Online</option>
              <option value="onsite">On site</option>
              <option value="hybrid">Hybrid</option>
            </select>
            <select value={closing} onChange={(e) => setClosing(e.currentTarget.value)} aria-label="Deadline">
              {Object.entries(CLOSING).map(([v, label]) => (
                <option key={v} value={v}>{label}</option>
              ))}
            </select>
            <label className="po-news-check">
              <input type="checkbox" checked={onlyNew} onChange={(e) => setOnlyNew(e.currentTarget.checked)} /> New only
            </label>
            {hiddenCount > 0 && (
              <label className="po-news-check">
                <input type="checkbox" checked={showHidden} onChange={(e) => setShowHidden(e.currentTarget.checked)} /> Show hidden ({hiddenCount})
              </label>
            )}
          </div>
        </>
      )}

      <div role="status" aria-live="polite">
        {notice && (
          <p className="po-news-older">
            {notice.hidden ? "Hidden" : "Shown again"}: {notice.title}.{" "}
            {notice.hidden && (
              <button
                type="button"
                className="po-news-latest"
                onClick={() => {
                  const o = all.find((x) => x.id === notice.id);
                  if (o) void toggle(o, false);
                }}
              >
                Undo
              </button>
            )}
          </p>
        )}
        {error && <p className="po-news-error">{error}</p>}
      </div>

      {shown.length ? (
        <ol className="po-news-list">
          {shown.map((o) => (
            <NewsRow
              key={o.id}
              item={o}
              fresh={isNew(o)}
              via={o.source ? VIA[o.source] : undefined}
              action={
                <button
                  type="button"
                  className="po-news-hide"
                  onClick={() => void toggle(o, !o.hidden)}
                  aria-label={`${o.hidden ? "Show again" : "Hide"}: ${o.title}`}
                >
                  <EyeOff size={13} aria-hidden="true" />
                  {o.hidden ? "Show again" : "Hide"}
                </button>
              }
            />
          ))}
        </ol>
      ) : all.length ? (
        <Empty
          title="No openings match"
          detail={filtered ? "Change or clear the filters to see more." : "Every opening is hidden. Tick Show hidden to see them."}
        />
      ) : (
        <Empty title="No openings yet" detail="The web is searched automatically at 7:00 each morning. Press Search now to search immediately." />
      )}
      {filtered && shown.length > 0 && shown.length < pool.length && (
        <p className="erp-muted po-news-count">
          Showing {shown.length} of {pool.length}.{" "}
          <button type="button" className="po-news-latest" onClick={clear}>Clear filters</button>
        </p>
      )}

      <p className="po-note">
        AI-compiled from live web search. Links come only from pages the search returned, but dates, eligibility and prizes can change: open the site and check before sharing with students.
      </p>
    </>
  );
}
