"use client";

import { useState } from "react";
import { donutArcs, roundedPercents, type StatusSegment } from "../lib/intelligence";

const HUES: Record<string, string> = {
  placed: "placed",
  eligible_not_placed: "eligible",
  not_eligible_not_placed: "ineligible",
  unknown_not_placed: "unknown",
};
const count = (value: number) => value.toLocaleString("en-IN");

/** Where the cohort stands. The centre shows the placed share, or the part being pointed at. */
export function DonutChart({ segments, definition }: { segments: StatusSegment[]; definition?: string }) {
  const [active, setActive] = useState<number | null>(null);
  const counts = segments.map((s) => Math.max(0, Number(s.count) || 0));
  const total = counts.reduce((a, b) => a + b, 0);
  const percents = roundedPercents(counts);
  const arcs = donutArcs(counts, 60, 60, 57, 41);
  const placed = segments.findIndex((s) => s.key === "placed");
  const centre = active ?? (placed >= 0 ? placed : 0);
  const hue = (key: string) => `po-hue-${HUES[key] ?? "unknown"}`;
  return (
    <figure className="erp-panel po-chart po-ring">
      <figcaption>
        <h3>Placement status</h3>
        {definition && (
          <details className="po-chart-more">
            <summary>How this is counted</summary>
            <p>{definition}</p>
          </details>
        )}
      </figcaption>
      {!total ? (
        <p className="po-chart-empty">No students in this cohort, so there is no placement status to show.</p>
      ) : (
        <>
          <div className="po-ring-body" onPointerLeave={() => setActive(null)}>
            <div className="po-ring-figure">
              <svg
                viewBox="0 0 120 120"
                role="img"
                aria-label={`Donut chart of ${count(total)} students: ${segments
                  .map((s, i) => `${s.label} ${count(counts[i])} (${percents[i].toFixed(1)}%)`)
                  .join(", ")}. The data table follows.`}
              >
                {arcs.map((arc) => (
                  <path
                    key={arc.index}
                    d={arc.path}
                    fillRule="evenodd"
                    className={hue(segments[arc.index].key)}
                    data-muted={(active !== null && active !== arc.index) || undefined}
                    onPointerEnter={() => setActive(arc.index)}
                  />
                ))}
              </svg>
              <p className="po-ring-centre" aria-hidden="true">
                <strong>{percents[centre].toFixed(1)}%</strong>
                <span>{segments[centre].label}</span>
              </p>
            </div>
            <ul className="po-ring-legend">
              {segments.map((s, i) => (
                <li key={s.key} data-active={active === i || undefined} onPointerEnter={() => setActive(i)}>
                  <i className={hue(s.key)} aria-hidden="true" />
                  <span>{s.label}</span>
                  <strong>{count(counts[i])}</strong>
                  <em>{percents[i].toFixed(1)}%</em>
                </li>
              ))}
              <li className="po-ring-total">
                <span>All students</span>
                <strong>{count(total)}</strong>
                <em>100%</em>
              </li>
            </ul>
          </div>
          <details className="po-chart-data">
            <summary>View data table</summary>
            <div className="erp-table-scroll" tabIndex={0}>
              <table>
                <caption>Placement status</caption>
                <thead>
                  <tr>
                    <th scope="col">Status</th>
                    <th scope="col">Students</th>
                    <th scope="col">Share</th>
                  </tr>
                </thead>
                <tbody>
                  {segments.map((s, i) => (
                    <tr key={s.key}>
                      <th scope="row">{s.label}</th>
                      <td>{count(counts[i])}</td>
                      <td>{percents[i].toFixed(1)}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        </>
      )}
    </figure>
  );
}
