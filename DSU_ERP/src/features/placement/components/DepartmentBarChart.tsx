"use client";

import { useState } from "react";
import { chartCount, formatCount, niceScale, type DepartmentBar } from "../lib/intelligence";

// Fixed order and colours: total is the grey context the other three are read against.
const SERIES = [
  { key: "total", label: "Total students", marker: "T" },
  { key: "driveEligible", label: "Eligible students", marker: "S" },
  { key: "eligible", label: "Placement eligible", marker: "E" },
  { key: "placed", label: "Students placed", marker: "P" },
] as const;
const departmentName = (row: DepartmentBar) => row.department || "Department not recorded";
const count = (value: number) => value.toLocaleString("en-IN");
const share = (value: number, total: number) => (total > 0 ? `${((value / total) * 100).toFixed(1)}%` : "—");

export function BarChart({ rows, definition }: { rows: DepartmentBar[]; definition?: string }) {
  const [active, setActive] = useState<string | null>(null);
  // An older backend sends no "eligible for a drive" count: leave that bar out rather than show zero.
  const series = SERIES.filter((s) => s.key !== "driveEligible" || rows.some((row) => row.driveEligible !== undefined));
  // One cleaned snapshot supplies the bars, tooltip, axis and table.
  const departments = rows.map((row) => ({
    ...row,
    total: chartCount(row.total),
    driveEligible: chartCount(row.driveEligible),
    eligible: chartCount(row.eligible),
    placed: chartCount(row.placed),
  }));
  const scale = niceScale(Math.max(0, ...departments.flatMap((row) => series.map((s) => row[s.key]))));
  const hasData = departments.some((row) => row.total > 0);

  return (
    <figure className="erp-panel po-chart po-dept">
      <figcaption>
        <h3>Department breakdown</h3>
        {definition && (
          <details className="po-chart-more">
            <summary>How this is counted</summary>
            <p>{definition}</p>
          </details>
        )}
      </figcaption>
      {!hasData ? (
        <p className="po-chart-empty">No students in this cohort, so there are no departments to compare.</p>
      ) : (
        <>
          <ul className="po-dept-legend">
            {series.map((s) => (
              <li key={s.key}>
                <i className={`po-hue-${s.key}`} aria-hidden="true" />
                <b>{s.marker}</b> {s.label}
              </li>
            ))}
          </ul>
          <div
            className="po-dept-plot"
            role="group"
            aria-label={`Grouped bar chart of ${series.map((s) => s.label.toLowerCase()).join(", ")} for ${rows.length} departments. The data table follows.`}
            onPointerLeave={() => setActive(null)}
            onKeyDown={(event) => {
              if (event.key === "Escape") setActive(null);
            }}
          >
            <div className="po-dept-grid" aria-hidden="true">
              {scale.ticks.map((tick) => (
                <span key={tick} style={{ left: `${(tick / scale.max) * 100}%` }}>
                  <em>{formatCount(tick)}</em>
                </span>
              ))}
            </div>
            {departments.map((row) => {
              const name = departmentName(row);
              return (
                <div
                  key={name}
                  className="po-dept-row"
                  tabIndex={0}
                  role="img"
                  data-active={active === name || undefined}
                  aria-label={`${name}: ${series.map((s) => `${count(row[s.key])} ${s.label.toLowerCase()}`).join(", ")}`}
                  onPointerEnter={() => setActive(name)}
                  onFocus={() => setActive(name)}
                  onBlur={() => setActive(null)}
                >
                  <span className="po-dept-name">{name}</span>
                  <div className="po-dept-bars">
                    {series.map((s) => (
                      <span className="po-dept-bar" key={s.key}>
                        <b>{s.marker}</b>
                        <span>
                          <i className={`po-hue-${s.key}`} style={{ width: `${(row[s.key] / scale.max) * 100}%` }} />
                          <em>{count(row[s.key])}</em>
                        </span>
                      </span>
                    ))}
                  </div>
                  {active === name && (
                    <div className="po-dept-tip" aria-hidden="true">
                      <strong>{name}</strong>
                      <table>
                        <tbody>
                          {series.map((s) => (
                            <tr key={s.key}>
                              <th><i className={`po-hue-${s.key}`} />{s.label}</th>
                              <td>{count(row[s.key])}</td>
                              <td>{s.key === "total" ? "" : share(row[s.key], row.total)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              );
            })}
            <p className="po-dept-axis">Number of students</p>
          </div>
          {departments.every((row) => row.placed === 0) && <p className="po-scope-note">No placed students in this selection.</p>}
          <details className="po-chart-data">
            <summary>View data table</summary>
            <div className="erp-table-scroll" tabIndex={0}>
              <table>
                <caption>Students by department</caption>
                <thead>
                  <tr>
                    <th scope="col">Department</th>
                    {series.map((s) => <th key={s.key} scope="col">{s.label}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {departments.map((row) => (
                    <tr key={departmentName(row)}>
                      <th scope="row">{departmentName(row)}</th>
                      {series.map((s) => <td key={s.key}>{count(row[s.key])}</td>)}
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
