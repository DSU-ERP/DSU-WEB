import { Check, CircleCheck, ClipboardList, Trophy, Users, X } from "lucide-react";
import { applicationStage, statusText } from "../lib/progress";

export type PlacementRecordData = {
  registrations: {
    id: string;
    status: string;
    current_round: number;
    created_at: string;
    drive_id: string;
    title: string;
    company: string;
    rounds: string[];
    package_lpa: string | number;
    job_category: string | null;
    employment_type: string | null;
    results: { round: number; name: string; result: "pass" | "fail" | "absent"; recorded_at: string }[];
  }[];
  offers: {
    id: string;
    company: string;
    title: string;
    package_lpa: string | number;
    category: string;
    status: string;
    created_at: string;
  }[];
  summary: {
    applied: number;
    interviews: number;
    roundsAttended: number;
    roundsCleared: number;
    absences: number;
    inProgress: number;
    selected: number;
    offers: number;
    activeOffers: number;
    accepted: number;
    highestPackage: number | null;
    highestCategory: string | null;
  };
};

const tone = (value: string) =>
  ["pass", "selected", "placed", "accepted", "offered"].includes(value)
    ? "good"
    : ["fail", "rejected", "revoked", "declined"].includes(value)
      ? "bad"
      : ["absent", "withdrawn"].includes(value)
        ? "warn"
        : "neutral";

// The student's own recruitment history: every drive they joined, each round
// result recorded by the placement office, and every offer they received.
export function PlacementRecord({ record }: { record: PlacementRecordData }) {
  const { summary } = record;
  return (
    <section className="st-record" aria-labelledby="st-record-title">
      <div className="st-panel-title">
        <h2 id="st-record-title">My placement track record</h2>
        <p className="st-muted">
          Recorded by the placement office after each round and offer decision.
        </p>
      </div>
      <dl className="st-dash-kpis" aria-label="Your track record at a glance">
        {[
          { label: "Drives applied", value: summary.applied, note: `${summary.inProgress} in progress`, Icon: ClipboardList },
          { label: "Interview opportunities", value: summary.interviews, note: `${summary.roundsAttended} rounds attended${summary.absences ? ` · ${summary.absences} missed` : ""}`, Icon: Users },
          { label: "Rounds cleared", value: summary.roundsCleared, note: `${summary.selected} final selections`, Icon: CircleCheck },
          {
            label: "Offers",
            value: summary.activeOffers,
            note: summary.highestPackage === null ? `${summary.offers} recorded in total` : `Highest ${summary.highestPackage} LPA · ${statusText(summary.highestCategory || "")}`,
            Icon: Trophy,
          },
        ].map(({ label, value, note, Icon }) => (
          <div key={label} className="st-dash-card">
            <dt>{label}</dt>
            <dd>{value}</dd>
            <dd className="st-dash-kpi-note">{note}</dd>
            <span className="st-dash-kpi-icon" aria-hidden="true"><Icon size={17} strokeWidth={1.8} /></span>
          </div>
        ))}
      </dl>
      <div className="st-pl-record">
        <section className="st-dash-card st-dash-panel" aria-labelledby="st-record-applications">
          <header><h2 id="st-record-applications">Applications and rounds</h2></header>
          {record.registrations.length ? (
            <ul className="st-pl-apps">
              {record.registrations.map((item) => (
                <li key={item.id}>
                  <div className="st-pl-app-head">
                    <div>
                      <strong>{item.company}</strong>
                      <span>
                        {item.title} · {item.package_lpa} LPA
                        {item.job_category ? ` · ${item.job_category}` : ""}
                      </span>
                    </div>
                    <span className={`st-chip st-chip-${tone(item.status)}`}>{statusText(item.status)}</span>
                  </div>
                  <ol className="st-pl-rounds" aria-label={`${item.company} rounds: ${applicationStage(item, item.rounds)?.label ?? ""}`}>
                    {item.rounds.map((round, index) => {
                      const result = item.results.find((r) => r.round === index + 1);
                      return (
                        <li
                          key={index}
                          data-result={result ? tone(result.result) : "pending"}
                          title={result ? `Recorded ${new Date(result.recorded_at).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium" })}` : "Not yet held"}
                        >
                          <span aria-hidden="true">{result?.result === "pass" ? <Check size={11} strokeWidth={3} /> : result?.result === "fail" ? <X size={11} strokeWidth={3} /> : index + 1}</span>
                          <small>{round}</small>
                          <em>{result ? statusText(result.result) : "Pending"}</em>
                        </li>
                      );
                    })}
                  </ol>
                </li>
              ))}
            </ul>
          ) : (
            <p className="st-muted">
              You have not applied to any drive yet. Eligible drives appear above,
              and you are notified when a new one matches your profile.
            </p>
          )}
        </section>
        <section className="st-dash-card st-dash-panel" aria-labelledby="st-record-offers">
          <header><h2 id="st-record-offers">Offers received</h2></header>
          {record.offers.length ? (
            <ul className="st-pl-offers">
              {record.offers.map((offer) => (
                <li key={offer.id}>
                  <span className="st-pl-logo" aria-hidden="true">{offer.company.trim().charAt(0).toUpperCase()}</span>
                  <div>
                    <strong>{offer.company}</strong>
                    <span>{offer.title}</span>
                    <small>
                      {offer.package_lpa} LPA · {statusText(offer.category)} ·{" "}
                      {new Date(offer.created_at).toLocaleDateString("en-IN", {
                        timeZone: "Asia/Kolkata",
                        dateStyle: "medium",
                      })}
                    </small>
                  </div>
                  <span className={`st-chip st-chip-${tone(offer.status)}`}>{statusText(offer.status)}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="st-muted">No offers recorded yet.</p>
          )}
          <p className="st-pl-rule">
            Upward-only rule: after an active offer, you can apply only to a
            higher package category.
          </p>
        </section>
      </div>
    </section>
  );
}
