import { Check, CircleCheck, ClipboardList, Trophy, Users, X } from "lucide-react";
import { applicationStage, statusText } from "../lib/progress";
import { OFFER_STATUS } from "../lib/offers";
import { OfferResponse } from "./OfferResponse";
import { OfferLetter, type OfferLetterState } from "./OfferLetter";
import { formatDate } from "@/shared/dates/format";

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
    stipend_monthly?: string | number | null;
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
    employment_type?: string | null;
    stipend_monthly?: string | number | null;
    // Answering offers (newer backends).
    revision?: number;
    respond_by?: string | null;
    can_respond?: boolean;
    /** The drive is paused: the offer waits, and its reply-by date moves when the drive resumes. */
    on_hold?: boolean;
    /** Imported from the placement office's records: read-only for the student. */
    recorded_by_office?: boolean;
    releases?: string[];
    released_for?: string | null;
    /** The uploaded offer letter (newer backends). */
    letter?: OfferLetterState;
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
    internshipOffers?: number;
    highestStipend?: number | null;
  };
};

const tone = (value: string) =>
  ["pass", "selected", "placed", "accepted", "offered"].includes(value)
    ? "good"
    : ["fail", "rejected", "revoked", "declined"].includes(value)
      ? "bad"
      : ["absent", "withdrawn", "released", "expired"].includes(value)
        ? "warn"
        : "neutral";

const rupees = (value: string | number) =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(Number(value));

// An internship is paid a monthly stipend; its stored package is only a
// stand-in, so it is never shown in LPA.
const pay = (item: { employment_type?: string | null; stipend_monthly?: string | number | null; package_lpa: string | number }) =>
  item.employment_type === "internship"
    ? item.stipend_monthly != null ? `${rupees(item.stipend_monthly)}/month stipend` : "Internship"
    : `${item.package_lpa} LPA`;

function offerNote(summary: PlacementRecordData["summary"]) {
  const stipend = summary.highestStipend != null ? `internship up to ${rupees(summary.highestStipend)}/month` : null;
  if (summary.highestPackage !== null)
    return `Highest ${summary.highestPackage} LPA · ${statusText(summary.highestCategory || "")}${stipend ? ` · ${stipend}` : ""}`;
  if (stipend) return stipend.charAt(0).toUpperCase() + stipend.slice(1);
  return `${summary.offers} recorded in total`;
}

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
            note: offerNote(summary),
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
                        {item.title} · {pay(item)}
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
                          title={result ? `Recorded ${formatDate(result.recorded_at)}` : "Not yet held"}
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
                      {pay(offer)} · {offer.employment_type === "internship" ? "Internship" : statusText(offer.category)} ·{" "}
                      {formatDate(offer.created_at)}
                    </small>
                  </div>
                  <span className={`st-chip st-chip-${tone(offer.status)}`}>{OFFER_STATUS[offer.status] ?? statusText(offer.status)}</span>
                  {offer.status === "released" && offer.released_for && (
                    <p className="st-offer-note">Released when you accepted the {offer.released_for} offer.</p>
                  )}
                  {offer.recorded_by_office && offer.status === "offered" && (
                    <p className="st-offer-note">Recorded by the placement office. Contact them to change it.</p>
                  )}
                  {offer.on_hold && offer.status === "offered" && !offer.recorded_by_office && (
                    <p className="st-offer-note">This drive is on hold. You can answer when it resumes, and the days on hold will be added to your reply-by date.</p>
                  )}
                  {offer.can_respond && offer.revision !== undefined && (
                    <OfferResponse
                      offer={{
                        id: offer.id,
                        revision: offer.revision,
                        company: offer.company,
                        package_lpa: offer.package_lpa,
                        respond_by: offer.respond_by ?? null,
                        releases: offer.releases ?? [],
                      }}
                    />
                  )}
                  {offer.letter && ["offered", "accepted"].includes(offer.status) && (
                    <OfferLetter offerId={offer.id} company={offer.company} letter={offer.letter} />
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <p className="st-muted">No offers recorded yet.</p>
          )}
          <p className="st-pl-rule">
            Upward-only rule: after an active offer, you can apply only to a
            higher package category. Internship drives stay open to you.
          </p>
        </section>
      </div>
    </section>
  );
}
