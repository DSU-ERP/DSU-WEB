import Link from "next/link";
import { CircleCheck, ClipboardList, Trophy } from "lucide-react";
import { Empty, PageTitle } from "./UI";
import { statusText } from "../lib/progress";
import { formatDate } from "@/shared/dates/format";

export type DriveInsightsData = {
  eligible: number;
  applied: number;
  selected: number;
  drives: {
    id: string;
    company: string;
    title: string;
    employment_type: string | null;
    package_lpa: string | number;
    stipend_monthly: string | number | null;
    drive_date: string | null;
    registration_deadline: string | null;
    state: "in-progress" | "on-hold" | "completed" | "cancelled";
    applied: boolean;
    application: string | null;
    selected: boolean;
  }[];
};

const STATE = { "in-progress": "In progress", "on-hold": "On hold", completed: "Completed", cancelled: "Cancelled" };
const applicationTone = (status: string | null) =>
  !status ? "neutral" : ["selected", "placed"].includes(status) ? "good" : status === "rejected" ? "bad" : status === "withdrawn" ? "warn" : "neutral";
const pay = (d: DriveInsightsData["drives"][number]) =>
  d.employment_type === "internship"
    ? d.stipend_monthly != null ? `₹${Number(d.stipend_monthly).toLocaleString("en-IN")} per month` : "Internship"
    : `${d.package_lpa} LPA`;

/** The drives a student was eligible for, and what came of each. */
export function DriveInsights({ data }: { data: DriveInsightsData }) {
  const share = (value: number) => (data.eligible ? `${Math.round((value / data.eligible) * 100)}% of eligible drives` : "No eligible drives yet");
  const figures = [
    { label: "Eligible drives", value: data.eligible, note: "Drives whose criteria you met", Icon: ClipboardList, width: data.eligible ? 100 : 0 },
    { label: "Applied", value: data.applied, note: share(data.applied), Icon: CircleCheck, width: data.eligible ? (data.applied / data.eligible) * 100 : 0 },
    { label: "Selected", value: data.selected, note: share(data.selected), Icon: Trophy, width: data.eligible ? (data.selected / data.eligible) * 100 : 0 },
  ];
  return (
    <>
      <PageTitle eyebrow="DSU / INSIGHTS" title="Insights" description="Every drive you were eligible for, how many you applied to and how many selected you." />
      <dl className="st-dash-kpis st-insight-kpis" aria-label="Your drives at a glance">
        {figures.map(({ label, value, note, Icon, width }) => (
          <div key={label} className="st-dash-card">
            <dt>{label}</dt>
            <dd>{value}</dd>
            <dd className="st-dash-kpi-note">{note}</dd>
            <span className="st-dash-kpi-icon" aria-hidden="true"><Icon size={17} strokeWidth={1.8} /></span>
            <span className="st-insight-track" aria-hidden="true"><i style={{ width: `${width}%` }} /></span>
          </div>
        ))}
      </dl>
      <section className="st-dash-card st-dash-panel" aria-labelledby="insight-drives">
        <header><h2 id="insight-drives">Drives you were eligible for</h2><Link href="/student/placement">All drives</Link></header>
        {data.drives.length ? (
          <div className="st-insight-scroll" tabIndex={0} role="region" aria-label="Drives you were eligible for">
            <table className="st-dash-table st-insight-table">
              <thead>
                <tr><th scope="col">Company</th><th scope="col">Role</th><th scope="col">Offer</th><th scope="col">Drive date</th><th scope="col">Drive status</th><th scope="col">Your application</th></tr>
              </thead>
              <tbody>
                {data.drives.map((d) => (
                  <tr key={d.id}>
                    <td><Link href={`/student/placement?drive=${d.id}`}>{d.company}</Link></td>
                    <td>{d.title}</td>
                    <td>{pay(d)}</td>
                    <td>{d.drive_date ? formatDate(d.drive_date) : "Not set"}</td>
                    <td><span className={`st-chip st-chip-${d.state === "on-hold" ? "warn" : "neutral"}`}>{STATE[d.state]}</span></td>
                    <td><span className={`st-chip st-chip-${applicationTone(d.application)}`}>{d.application ? statusText(d.application) : "Not applied"}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <Empty title="No drives yet" href="/student/placement" label="See placement drives">
            Upcoming drives you are eligible for are counted here as soon as they are published.
          </Empty>
        )}
        <p className="st-pl-rule">Insights start with upcoming drives. Drives held before this page was added are not counted.</p>
      </section>
    </>
  );
}
