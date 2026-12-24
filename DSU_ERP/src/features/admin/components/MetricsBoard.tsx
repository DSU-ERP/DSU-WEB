"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { AlertTriangle, CheckCircle2, CircleHelp, OctagonAlert, RefreshCw } from "lucide-react";
import {
  HEALTH_LABEL,
  METRIC_RANGES,
  formatValue,
  health,
  showsHealth,
  statGroups,
  type Health,
  type MetricChart,
  type MetricsRange,
  type MetricsSnapshot,
} from "../lib/metrics";
import { formatDate, formatDateTime } from "@/shared/dates/format";

const REFRESH_MS = 30000;
const SECTIONS = ["Traffic", "Server", "Containers", "Database"];
const HEALTH_ICON: Record<Health, typeof CheckCircle2> = { ok: CheckCircle2, warn: AlertTriangle, bad: OctagonAlert, unknown: CircleHelp };

/** Live server, API, container and database metrics for admins. Refreshes every 30 s while visible. */
export function MetricsBoard({
  initial,
  initialRange,
  initialError,
}: {
  initial: MetricsSnapshot | null;
  initialRange: MetricsRange;
  initialError: string;
}) {
  const [data, setData] = useState(initial);
  const [range, setRange] = useState<MetricsRange>(initialRange);
  const [error, setError] = useState(initialError);
  const [loading, setLoading] = useState(false);
  const request = useRef(0);

  const load = useCallback(async (next: MetricsRange) => {
    const id = ++request.current;
    setLoading(true);
    try {
      const res = await fetch(`/admin/api/metrics?range=${next}`, { cache: "no-store" });
      const body = await res.json().catch(() => ({}));
      if (id !== request.current) return;
      if (!res.ok) throw new Error(body.error || "Metrics could not be loaded.");
      setData(body.data);
      setError("");
    } catch (e) {
      if (id === request.current) setError(e instanceof Error ? e.message : "Metrics could not be loaded.");
    } finally {
      if (id === request.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    const tick = () => {
      if (document.visibilityState === "visible") void load(range);
    };
    const timer = setInterval(tick, REFRESH_MS);
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [load, range]);

  const choose = (next: MetricsRange) => {
    setRange(next);
    const url = new URL(window.location.href);
    url.searchParams.set("range", next);
    window.history.replaceState(null, "", url);
    void load(next);
  };

  return (
    <div className="mx">
      <div className="aw-top">
        <div className="aw-title">
          <h1>Metrics</h1>
          <p className="erp-muted">
            Who is online, emails, bandwidth, and the health of the server and database. Updates every 30 seconds.
            {data && <> Last read {new Date(data.generatedAt).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", second: "2-digit" })}.</>}
          </p>
        </div>
        <div className="aw-controls">
          <div className="aw-segment" role="group" aria-label="Time range">
            {METRIC_RANGES.map((r) => (
              <button key={r.key} type="button" aria-pressed={range === r.key} onClick={() => choose(r.key)}>
                {r.label}
              </button>
            ))}
          </div>
          <button type="button" className="erp-secondary mx-refresh" onClick={() => void load(range)} disabled={loading} aria-label="Refresh now">
            <RefreshCw size={14} aria-hidden="true" className={loading ? "mx-spin" : undefined} />
            {loading ? "Updating" : "Refresh"}
          </button>
        </div>
      </div>

      {error && (
        <p className="erp-form-error" role="alert">
          {error}
        </p>
      )}

      {data && (
        <>
          {statGroups(data.stats).map((group, i) => (
            <section key={group.name} className="mx-section" aria-labelledby={`mx-group-${i}`}>
              <h2 id={`mx-group-${i}`}>{group.name}</h2>
              <div className="mx-stats">
                {group.stats.map((s) => {
                  const h = health(s);
                  const Icon = HEALTH_ICON[h];
                  return (
                    <div key={s.key} className={`mx-stat mx-${h}`}>
                      <span className="mx-stat-label">{s.label}</span>
                      <strong>{formatValue(s.value, s.unit)}</strong>
                      {showsHealth(s) ? (
                        <span className="mx-health">
                          <Icon size={13} aria-hidden="true" />
                          {HEALTH_LABEL[h]}
                        </span>
                      ) : (
                        <span className="mx-note">{s.note}</span>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          ))}
          {SECTIONS.map((section) => (
            <section key={section} className="mx-section" aria-labelledby={`mx-${section}`}>
              <h2 id={`mx-${section}`}>{section}</h2>
              <div className="mx-grid">
                {data.charts
                  .filter((c) => c.section === section)
                  .map((c) => (
                    <LineChart key={c.key} chart={c} start={data.start} end={data.end} step={data.step} range={range} />
                  ))}
              </div>
            </section>
          ))}
        </>
      )}
    </div>
  );
}

// ---- Line chart ------------------------------------------------------------------
const H = 180;
const PAD = { top: 10, right: 12, bottom: 24, left: 64 };

function niceMax(v: number) {
  if (v <= 0) return 1;
  const p = 10 ** Math.floor(Math.log10(v));
  const f = v / p;
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * p;
}

function timeLabel(t: number, range: MetricsRange) {
  const d = new Date(t * 1000);
  return range === "7d"
    ? formatDate(d)
    : d.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", hour12: false });
}

function LineChart({ chart, start, end, step, range }: { chart: MetricChart; start: number; end: number; step: number; range: MetricsRange }) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(480);
  const [hover, setHover] = useState<number | null>(null);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => setWidth(Math.max(240, Math.floor(entry.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const series = chart.series.slice(0, 8);
  const values = series.flatMap((s) => s.points.map(([, v]) => v).filter((v): v is number => v !== null));
  const top = chart.max ?? niceMax(Math.max(0, ...values) * 1.1);
  const innerW = width - PAD.left - PAD.right;
  const innerH = H - PAD.top - PAD.bottom;
  const x = (t: number) => PAD.left + ((t - start) / Math.max(1, end - start)) * innerW;
  const y = (v: number) => PAD.top + innerH - (Math.min(v, top) / top) * innerH;
  const path = (points: [number, number | null][]) => {
    let d = "";
    let pen = false;
    let last = -Infinity;
    for (const [t, v] of points) {
      // A missing reading (null, or a skipped step) breaks the line instead of bridging it.
      if (v === null || t - last > step * 1.5) pen = false;
      if (v !== null) last = t;
      if (v === null) continue;
      d += `${pen ? "L" : "M"}${x(t).toFixed(1)},${y(v).toFixed(1)}`;
      pen = true;
    }
    return d;
  };
  const times = series[0]?.points.map(([t]) => t) ?? [];
  const ticks = [0, 0.5, 1].map((f) => top * f);
  const xTicks = [start, start + (end - start) / 2, end];
  const at = hover === null ? null : times[hover];
  const empty = !values.length;

  return (
    <figure className="erp-panel mx-chart">
      <figcaption>
        <h3>{chart.title}</h3>
        {series.length > 1 && (
          <ul className="mx-legend">
            {series.map((s, i) => (
              <li key={s.name}>
                <span className="mx-swatch" style={{ background: `var(--mx-${i + 1})` }} aria-hidden="true" />
                {s.name}
              </li>
            ))}
          </ul>
        )}
      </figcaption>
      <div ref={box} className="mx-plot">
        {empty ? (
          <p className="mx-empty">{chart.error ? "This chart could not be read." : "Nothing recorded in this period."}</p>
        ) : (
          <svg
            width={width}
            height={H}
            role="img"
            aria-label={`${chart.title}. ${series.map((s) => `${s.name}: latest ${formatValue(s.points.at(-1)?.[1] ?? null, chart.unit)}`).join("; ")}`}
            onPointerMove={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              const t = start + ((e.clientX - rect.left - PAD.left) / innerW) * (end - start);
              let best = 0;
              for (let i = 1; i < times.length; i++) if (Math.abs(times[i] - t) < Math.abs(times[best] - t)) best = i;
              setHover(times.length ? best : null);
            }}
            onPointerLeave={() => setHover(null)}
          >
            {ticks.map((v) => (
              <g key={v}>
                <line className="mx-grid-line" x1={PAD.left} x2={width - PAD.right} y1={y(v)} y2={y(v)} />
                <text className="mx-axis" x={PAD.left - 8} y={y(v)} dy="0.32em" textAnchor="end">
                  {formatValue(v, chart.unit)}
                </text>
              </g>
            ))}
            {xTicks.map((t, i) => (
              <text key={t} className="mx-axis" x={x(t)} y={H - 6} textAnchor={i === 0 ? "start" : i === 2 ? "end" : "middle"}>
                {timeLabel(t, range)}
              </text>
            ))}
            {series.map((s, i) => (
              <path key={s.name} d={path(s.points)} fill="none" stroke={`var(--mx-${i + 1})`} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
            ))}
            {at !== null && at !== undefined && (
              <g>
                <line className="mx-crosshair" x1={x(at)} x2={x(at)} y1={PAD.top} y2={PAD.top + innerH} />
                {series.map((s, i) => {
                  const v = s.points.find(([t]) => t === at)?.[1];
                  return v === null || v === undefined ? null : (
                    <circle key={s.name} cx={x(at)} cy={y(v)} r={4} fill={`var(--mx-${i + 1})`} className="mx-dot" />
                  );
                })}
              </g>
            )}
          </svg>
        )}
        {at !== null && at !== undefined && !empty && (
          <div className="mx-tip" style={{ left: Math.min(Math.max(x(at) + 12, 0), width - 190) }} role="status">
            <strong>{formatDateTime(new Date(at * 1000))}</strong>
            {series.map((s, i) => (
              <span key={s.name}>
                <i className="mx-swatch" style={{ background: `var(--mx-${i + 1})` }} aria-hidden="true" />
                {s.name}
                <b>{formatValue(s.points.find(([t]) => t === at)?.[1] ?? null, chart.unit)}</b>
              </span>
            ))}
          </div>
        )}
      </div>
    </figure>
  );
}
