import type { ReactNode } from "react";
import { Facts, Metrics, Table, offerListColumns, shown } from "@/features/placement/components/UI";
import { OfferControls } from "@/features/placement/components/OfferControls";
import { offerPay } from "@/features/placement/lib/drive-columns";
import { label, text, type Json, type Row } from "@/features/placement/lib/types";
import { studentDetails } from "@/features/placement/lib/student-details";
import { FileButton } from "@/shared/files/FileButton";
import { formatDate, formatDateTime } from "@/shared/dates/format";

const results = (r: Row) => (Array.isArray(r.results) ? (r.results as Row[]) : []);
const empty = (v: unknown) => v === null || v === undefined || v === "";

function Details({ title, entries }: { title: string; entries: [string, Json][] }) {
  return (
    <div>
      <h3>{title}</h3>
      <dl className="po-facts">
        {entries.map(([name, value]) => (
          <div key={name}>
            <dt>{name}</dt>
            <dd>{empty(value) ? <span className="erp-muted">Not recorded</span> : Array.isArray(value) ? value.map(text).join(", ") : shown(value)}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

/** One offer: what was offered, the student's offer letter, and what an officer can do about it. */
function OfferCard({ offer }: { offer: Row }) {
  const letter = (offer.letter ?? {}) as Row;
  return (
    <li className="po-offer-card">
      <Table
        caption={`Offer from ${text(offer.company)}`}
        rows={[offer]}
        columns={offerListColumns.filter((c) => !["name", "usn", "department"].includes(c.key))}
      />
      <div className="po-offer-letter">
        <strong>Offer letter</strong>
        {typeof letter.file_id === "string" ? (
          <>
            <FileButton id={letter.file_id} label="Open offer letter" />
            <span className="erp-muted">Uploaded {formatDate(String(letter.uploaded_at ?? "").slice(0, 10))}</span>
          </>
        ) : (
          <span className="erp-muted">{letter.due ? "Not uploaded yet. The student is reminded on their dashboard." : "Not uploaded."}</span>
        )}
      </div>
      <details className="po-offer-actions">
        <summary>Record a decision or correct this offer</summary>
        <OfferControls offer={offer} />
      </details>
    </li>
  );
}

/**
 * Everything the office holds on one student, in the order officers read it:
 * recorded details, placement details, verified topics, then the rest
 * (`more`) and the recruitment timeline, closed until opened.
 */
export function StudentProfile({ student, topics, more }: { student: Row; topics: ReactNode; more?: ReactNode }) {
  const offers = (student.offers ?? []) as Row[],
    registrations = (student.registrations ?? []) as Row[],
    timeline = (student.timeline ?? []) as Row[];
  // An internship pays a stipend, so a salary always ranks above it.
  const salary = (o: Row) => (o.category === "internship" ? 0 : Number(o.package_lpa));
  const active = offers.filter((o) => o.active).sort((a, b) => salary(b) - salary(a));
  const salaried = offers.filter((o) => o.category !== "internship");
  const count = (test: (v: Row) => boolean) => registrations.reduce((sum, r) => sum + results(r).filter(test).length, 0);
  const { personal, academic } = studentDetails(student);
  return (
    <>
      <p className="erp-eyebrow">
        {text(student.usn)} · {text(student.department)} · Batch {text(student.batch)}
      </p>
      <h1>{text(student.name)}</h1>

      <section id="student-details" className="erp-panel po-anchor" aria-labelledby="student-details-heading">
        <h2 id="student-details-heading">Student details</h2>
        {!student.contact && <p className="po-note">No contact details are recorded for this student.</p>}
        <div className="po-split">
          <Details title="Personal and contact" entries={personal} />
          <Details title="Academic and admission" entries={academic} />
        </div>
      </section>

      <section id="placement-details" className="po-anchor" aria-labelledby="placement-details-heading">
        <h2 id="placement-details-heading" className="po-record-heading">Placement details</h2>
        <p className="erp-muted">
          Current placement:{" "}
          {active[0] ? `${text(active[0].company)} · ${label(text(active[0].category))} · ${offerPay(active[0])}${active[0].category === "internship" ? "" : " LPA"}` : "No active offers"}
        </p>
        <Metrics
          data={{
            drives_applied: registrations.length,
            rounds_attended: count((v) => v.result !== "absent"),
            rounds_cleared: count((v) => v.result === "pass"),
            selected: registrations.filter((r) => ["selected", "placed"].includes(String(r.status))).length,
            active_offers: active.length,
            highest_package: salaried.length ? Math.max(...salaried.map(salary)) : null,
          }}
          titles={{ highest_package: "Highest package (LPA)" }}
          links={{ ...Object.fromEntries(["drives_applied", "rounds_attended", "rounds_cleared", "selected"].map((k) => [k, "#participation"])), active_offers: "#offers" }}
          keys={["drives_applied", "rounds_attended", "rounds_cleared", "selected", "active_offers", "highest_package"]}
        />
        <div id="offers" className="erp-panel po-anchor">
          <h3>Offers</h3>
          {offers.length ? (
            <ul className="po-offer-list">{offers.map((o) => <OfferCard key={String(o.id)} offer={o} />)}</ul>
          ) : (
            <p className="erp-muted">No offers recorded.</p>
          )}
        </div>
        <div id="participation" className="erp-panel po-dense po-anchor">
          <h3>Drives and rounds</h3>
          <Table
            caption="Student registrations"
            rows={registrations}
            columns={[
              { key: "company" },
              { key: "drive", title: "Role", link: (r) => `/placement/drives/${r.drive_id}` },
              { key: "status", title: "Application" },
              {
                key: "rounds_cleared",
                title: "Rounds cleared",
                render: (r) => `${results(r).filter((v) => v.result === "pass").length} / ${Array.isArray(r.rounds) ? r.rounds.length : "?"}`,
              },
              {
                key: "results",
                title: "Round results",
                render: (r) => results(r).map((v) => `${text(v.round_name)}: ${text(v.result)}`).join(" · ") || "Not started",
              },
              { key: "created_at", title: "Registered" },
            ]}
          />
        </div>
      </section>

      {topics}
      {more}

      {[["Career insight", student.prediction], ["Recorded points", student.points]].map(([title, value]) =>
        value ? (
          <details key={String(title)} className="erp-panel po-student-more">
            <summary>{String(title)}</summary>
            <Facts data={value as Row} />
          </details>
        ) : null,
      )}
      <details className="erp-panel po-student-more">
        <summary>Recruitment timeline</summary>
        {timeline.length ? (
          <>
            <p className="po-note">The most recent 200 recorded events are shown.</p>
            <ol className="po-timeline">
              {timeline.map((event, i) => (
                <li key={i}>
                  <time>{formatDateTime(event.created_at)}</time>
                  <strong>{text(event.action).replaceAll(".", " · ")}</strong>
                  <Facts data={event.details as Row} />
                </li>
              ))}
            </ol>
          </>
        ) : (
          <p>No recruitment activity recorded.</p>
        )}
      </details>
    </>
  );
}
