// Placement Overview charts: hand-built and dependency free. Every chart has
// a title, a definition from the API, a legend with text labels (series also
// differ by line style, marker shape or fill pattern, never by colour alone),
// an aria-label summary and an expandable data table. With no data the
// chart says so instead of drawing anything.
import {
  chartCount,
  labelEvery,
  linePoints,
  monthLabel,
  niceScale,
  type ProgressPoint,
} from "@/features/placement/lib/intelligence";

const SERIES = [
  { key: "studentsPlaced", label: "Students placed", tone: "placed", shape: "circle" },
  { key: "offersRecorded", label: "Offers recorded", tone: "offers", shape: "square" },
  { key: "drivesCompleted", label: "Drives completed", tone: "drives", shape: "diamond" },
] as const;


function Legend({ items }: { items: { label: string; tone: string; shape?: string; extra?: React.ReactNode }[] }) {
  return (
    <ul className="po-legend">
      {items.map((item) => (
        <li key={item.label}>
          <i className={`po-key po-tone-${item.tone}${item.shape ? ` po-shape-${item.shape}` : ""}`} aria-hidden="true" />
          <span>{item.label}</span>
          {item.extra}
        </li>
      ))}
    </ul>
  );
}

export function LineChart({ points, definition }: { points: ProgressPoint[]; definition?: string }) {
  // One cleaned series per line (finite, never negative) feeds the plot, the
  // summary and the data table, so they always agree.
  const values = SERIES.map((s) => points.map((p) => chartCount(p[s.key])));
  const totals = values.map((series) => series.reduce((sum, v) => sum + v, 0));
  const scale = niceScale(Math.max(0, ...values.flat()));
  const step = labelEvery(points.length, 6);
  const range = points.length
    ? `${monthLabel(points[0].month)} to ${monthLabel(points[points.length - 1].month)}`
    : "";
  return (
    <figure className="erp-panel po-chart po-chart-line">
      <figcaption>
        <h3>Placement progress by month</h3>
        <p className="po-chart-def">
          Months are when offers were recorded in the ERP, because no real
          offer date is stored. Drives are counted by drive date.
        </p>
        {definition && (
          <details className="po-chart-more">
            <summary>How this is counted</summary>
            <p>{definition}</p>
          </details>
        )}
      </figcaption>
      {!points.length || totals.every(value => value === 0) ? (
        <p className="po-chart-empty">
          No placement events recorded yet for this cohort. The chart appears
          once offers or completed drives are recorded.
        </p>
      ) : (
        <>
          <Legend items={SERIES.map((s) => ({ label: s.label, tone: s.tone, shape: s.shape }))} />
          <div
            className="po-line"
            role="img"
            aria-label={`Line chart, ${range}: ${SERIES.map((s, i) => `${totals[i]} ${s.label.toLowerCase()}`).join(", ")} in total. The data table follows.`}
          >
            <div className="po-line-y" aria-hidden="true">
              {scale.ticks.map((t) => (
                <span key={t} style={{ top: `${100 - (t / scale.max) * 100}%` }}>
                  {t}
                </span>
              ))}
            </div>
            <div className="po-line-plot">
              <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true" focusable="false">
                {scale.ticks.map((t) => (
                  <line
                    key={t}
                    x1="0"
                    x2="100"
                    y1={100 - (t / scale.max) * 100}
                    y2={100 - (t / scale.max) * 100}
                    className="po-grid"
                    vectorEffect="non-scaling-stroke"
                  />
                ))}
                {SERIES.map((s, si) => (
                  <polyline
                    key={s.key}
                    className={`po-series po-tone-${s.tone}`}
                    points={linePoints(values[si], scale.max)
                      .map((p) => `${p.x},${p.y}`)
                      .join(" ")}
                    vectorEffect="non-scaling-stroke"
                  />
                ))}
              </svg>
              {SERIES.map((s, si) =>
                linePoints(values[si], scale.max).map((p, i) => (
                  <span
                    key={s.key + i}
                    className={`po-mark po-tone-${s.tone} po-shape-${s.shape}`}
                    style={{ left: `${p.x}%`, top: `${p.y}%` }}
                    title={`${monthLabel(points[i].month)}: ${p.value} ${s.label.toLowerCase()}`}
                  />
                )),
              )}
            </div>
            <div className="po-line-x" aria-hidden="true">
              {points.map((p, i) =>
                i % step === 0 ? (
                  <span
                    key={p.month}
                    className={(i / step) % 2 ? "po-x-alt" : undefined}
                    style={{
                      left: `${linePoints(points.map(() => 0), 1)[i].x}%`,
                      // Labels near an edge align to it so none spills out.
                      transform: (() => {
                        const x = linePoints(points.map(() => 0), 1)[i].x;
                        return points.length > 1 && x < 12
                          ? "none"
                          : points.length > 1 && x > 88
                            ? "translateX(-100%)"
                            : "translateX(-50%)";
                      })(),
                    }}
                  >
                    {monthLabel(p.month)}
                  </span>
                ) : null,
              )}
            </div>
          </div>
          <details className="po-chart-data"><summary>View data table</summary><div className="erp-table-scroll" tabIndex={0}><table>
            <caption>Placement progress by month</caption>
            <thead>
              <tr>
                <th scope="col">Month</th>
                {SERIES.map((s) => (
                  <th key={s.key} scope="col">{s.label}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {points.map((p, i) => (
                <tr key={p.month}>
                  <th scope="row">{monthLabel(p.month)}</th>
                  {SERIES.map((s, si) => (
                    <td key={s.key}>{values[si][i]}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table></div></details>
        </>
      )}
    </figure>
  );
}

export { BarChart } from "./DepartmentBarChart";
export { DonutChart } from "./StatusDonut";
