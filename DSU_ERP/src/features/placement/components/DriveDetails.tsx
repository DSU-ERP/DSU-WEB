"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Pencil } from "lucide-react";
import { label, text, type Report, type Row } from "../lib/types";
import { driveStatusLabel } from "../lib/drive-status";
import { DriveEditor } from "./DriveEditor";
import { companyChoices } from "@/app/placement/actions";
import { formatDate } from "@/shared/dates/format";

const blank = (value: unknown) => value === null || value === undefined || value === "";
const list = (value: unknown) =>
  Array.isArray(value) ? value.map(String).filter(Boolean) : [];
/** Skills and documents are stored as free text; split on commas, semicolons or new lines. */
const items = (value: unknown) =>
  typeof value === "string" ? value.split(/[\n,;]+/).map((v) => v.trim()).filter(Boolean) : list(value);
const employment = (value: unknown) =>
  value === "internship-ppo" ? "Internship + PPO" : blank(value) ? "—" : label(String(value));
const safeUrl = (value: unknown) =>
  typeof value === "string" && /^https?:\/\//i.test(value) ? value : null;

/**
 * Everything recorded about a drive's role. With `editor`, the officer edits
 * it in place: Edit turns this section into the drive form, and saving or
 * cancelling returns to the details. There is no separate edit panel.
 */
export function DriveDetails({
  drive,
  company,
  editor,
}: {
  drive: Row;
  company: unknown;
  editor?: { options: Report["options"]; note?: string };
}) {
  const [editing, setEditing] = useState(false);
  // The other companies load when the editor opens; until then (or if that
  // fails) the drive's own company is the choice, so saving always works.
  const [choices, setChoices] = useState<Row[] | null>(null);
  const [choicesError, setChoicesError] = useState("");
  useEffect(() => {
    if (!editing || choices) return;
    let open = true;
    const failed = () => { if (open) setChoicesError("The other companies could not be loaded. This drive's company is kept; close and choose Edit again to change it."); };
    companyChoices().then((result) => {
      if (!open) return;
      if (result.error) return failed();
      setChoicesError("");
      setChoices(result.companies);
    }, failed);
    return () => { open = false; };
  }, [editing, choices]);
  const own = { id: drive.company_id, name: choices ? `${text(company)} (inactive)` : text(company) } as Row;
  const companies = choices?.some((c) => c.id === drive.company_id) ? choices : [own, ...(choices ?? [])];
  const section = useRef<HTMLElement>(null);
  const editButton = useRef<HTMLButtonElement>(null);
  const opened = useRef(false);
  // Opening moves focus to the first field; closing returns it to Edit.
  useEffect(() => {
    if (editing) section.current?.querySelector<HTMLElement>("form input:not([type=hidden]), form select, form textarea")?.focus();
    else if (opened.current) editButton.current?.focus();
    opened.current = editing;
  }, [editing]);
  // A link to #edit-drive (the walkthrough's Edit and Publish steps) opens the editor here.
  // The hash is cleared once used, so a later refresh (after saving) does not reopen it.
  const editable = Boolean(editor);
  useEffect(() => {
    if (!editable) return;
    const check = () => {
      if (window.location.hash !== "#edit-drive") return;
      history.replaceState(null, "", window.location.pathname + window.location.search);
      setEditing(true);
      section.current?.scrollIntoView({ block: "start" });
    };
    check();
    window.addEventListener("hashchange", check);
    return () => window.removeEventListener("hashchange", check);
  }, [editable]);
  const rounds = list(drive.rounds);
  const branches = list(drive.branches);
  const skills = items(drive.skills);
  const documents = items(drive.required_documents);
  const pdf = safeUrl(drive.original_pdf_url);
  const description = typeof drive.description === "string" ? drive.description.trim() : "";

  const role: [string, React.ReactNode][] = [
    [
      "Company",
      blank(drive.company_id) ? text(company) : (
        <Link href={`/placement/companies/${drive.company_id}`}>{text(company)}</Link>
      ),
    ],
    ["Role", text(drive.title)],
    ["Job category", text(drive.job_category)],
    ["Employment type", employment(drive.employment_type)],
    ["Package", blank(drive.package_lpa) ? "—" : `${text(drive.package_lpa)} LPA`],
    ["Stipend", blank(drive.stipend_monthly) ? "—" : `₹${Number(drive.stipend_monthly).toLocaleString("en-IN")} per month`],
    ["Package category", blank(drive.category) ? "—" : label(String(drive.category))],
    ["Location", text(drive.location)],
  ];
  const schedule: [string, React.ReactNode][] = [
    ["Passing-out batch", text(drive.batch)],
    ["Academic year", text(drive.academic_year)],
    ["Drive date", formatDate(drive.drive_date)],
    ["Registration deadline", formatDate(drive.registration_deadline)],
    ["Status", driveStatusLabel(drive)],
    ["Visible to students", drive.published ? "Published" : "Not published"],
  ];
  const eligibility: [string, React.ReactNode][] = [
    ["Minimum CGPA", text(drive.min_cgpa)],
    ["Maximum current backlogs", text(drive.max_backlogs)],
    ["Minimum attendance", blank(drive.min_attendance) ? "No limit" : `${text(drive.min_attendance)}%`],
    ["Branches", branches.length ? branches.join(", ") : "All branches"],
  ];

  return (
    <section ref={section} id="role-details" className="erp-panel po-drive-details" aria-labelledby="drive-details-heading">
      <header className="po-drive-details-head">
        <h2 id="drive-details-heading">{editing ? "Edit role details" : "Role details"}</h2>
        {editor && !editing && (
          <button ref={editButton} type="button" className="erp-secondary po-drive-edit" onClick={() => setEditing(true)}>
            <Pencil size={14} aria-hidden="true" />
            Edit
          </button>
        )}
        {editor && editing && (
          <button type="button" className="erp-secondary po-drive-edit" onClick={() => setEditing(false)}>
            Cancel
          </button>
        )}
      </header>
      {editor && editing ? (
        <>
          {editor.note && <p className="erp-muted">{editor.note}</p>}
          {choicesError && <p className="erp-muted" role="status">{choicesError}</p>}
          <DriveEditor drive={drive} companies={companies} options={editor.options} onSaved={() => setEditing(false)} />
        </>
      ) : (
      <>
      <div className="po-drive-details-grid">
        <Facts title="The role" rows={role} />
        <Facts title="Schedule" rows={schedule} />
        <Facts title="Eligibility" rows={eligibility} />
      </div>

      <div className="po-drive-details-block">
        <h3>Job description</h3>
        {description ? <p className="po-drive-description">{description}</p> : <p className="erp-muted">No description recorded.</p>}
      </div>

      <div className="po-drive-details-grid">
        <div className="po-drive-details-block">
          <h3>Selection rounds</h3>
          {rounds.length ? (
            <ol className="po-drive-rounds">{rounds.map((r, i) => <li key={`${i}-${r}`}>{r}</li>)}</ol>
          ) : <p className="erp-muted">No rounds recorded.</p>}
        </div>
        <div className="po-drive-details-block">
          <h3>Required skills</h3>
          {skills.length ? (
            <ul className="po-drive-tags">{skills.map((s) => <li key={s}>{s}</li>)}</ul>
          ) : <p className="erp-muted">None recorded.</p>}
        </div>
        <div className="po-drive-details-block">
          <h3>Required documents</h3>
          {documents.length ? (
            <ul className="po-drive-list">{documents.map((d) => <li key={d}>{d}</li>)}</ul>
          ) : <p className="erp-muted">None recorded.</p>}
          {pdf && <p className="po-drive-pdf"><a href={pdf} target="_blank" rel="noopener noreferrer">Original drive PDF ↗</a></p>}
        </div>
      </div>
      </>
      )}
    </section>
  );
}

function Facts({ title, rows }: { title: string; rows: [string, React.ReactNode][] }) {
  return (
    <div className="po-drive-details-block">
      <h3>{title}</h3>
      <dl className="po-facts">
        {rows.map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
