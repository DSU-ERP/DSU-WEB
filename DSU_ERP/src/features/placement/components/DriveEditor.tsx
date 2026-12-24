"use client";
import { useState } from "react";
import { ChangeForm, DateInput, FieldError, RoundsInput } from "./Controls";
import { BranchPicker } from "./BranchPicker";
import type { Report, Row } from "@/features/placement/lib/types";
import { EMPLOYMENT_TYPES, JOB_CATEGORIES, label, text } from "@/features/placement/lib/types";
export function DriveEditor({
  drive,
  companies,
  options,
  defaultCompany,
  prefill,
  onCompanyChange,
  onSaved,
}: {
  drive?: Row;
  companies: Row[];
  options: Report["options"];
  defaultCompany?: string;
  /** Reviewable defaults for a new drive (from the company's saved drive details); never saved automatically. */
  prefill?: Row;
  /** New drives only: fill the form from the chosen company's drive details. */
  onCompanyChange?: (companyId: string) => void;
  /** Existing drives: called after a successful save (the inline editor closes). */
  onSaved?: () => void;
}) {
  const d = drive || prefill || {},
    existing = !!drive;
  return (
    <ChangeForm
      action="drive.save"
      validate="drive"
      base={existing ? { id: d.id, revision: d.revision } : {}}
      destination={
        existing ? `/placement/drives/${d.id}` : "/placement/drives/:id"
      }
      onSaved={onSaved}
    >
      {/* The academic year follows from the batch; a saved drive keeps its own. */}
      {existing && d.academic_year ? <input type="hidden" name="academic_year" value={String(d.academic_year)} /> : null}
      <div className="po-split">
        <CompanyField
          companies={companies}
          existing={existing}
          defaultValue={String(d.company_id || defaultCompany || "")}
          defaultName={String(d.company_name || "")}
          onCompanyChange={onCompanyChange}
        />
        <label>
          Job role
          <input
            name="title"
            required
            maxLength={200}
            defaultValue={String(d.title || "")}
          />
          <FieldError name="title" />
        </label>
      </div>
      <div className="po-split">
        <label>
          Job category
          <input
            name="job_category"
            list="po-job-categories"
            maxLength={100}
            placeholder="e.g. Software / IT"
            defaultValue={String(d.job_category || "")}
          />
          <datalist id="po-job-categories">
            {JOB_CATEGORIES.map((v) => (
              <option key={v} value={v} />
            ))}
          </datalist>
        </label>
        <label>
          Employment type
          <select name="employment_type" defaultValue={String(d.employment_type || "")}>
            <option value="">Not specified</option>
            {EMPLOYMENT_TYPES.map((v) => (
              <option key={v} value={v}>
                {v === "internship-ppo" ? "Internship + PPO" : label(v)}
              </option>
            ))}
          </select>
        </label>
        <label>
          Openings (people to hire) · optional
          <input
            name="openings"
            type="number"
            min="1"
            max="99999"
            step="1"
            placeholder="Not specified"
            defaultValue={d.openings === null || d.openings === undefined ? "" : String(d.openings)}
          />
          <FieldError name="openings" />
        </label>
        <label>
          Stipend per month (₹) · internships
          <input
            name="stipend_monthly"
            type="number"
            min="0"
            max="10000000"
            step="any"
            placeholder="Not specified"
            defaultValue={d.stipend_monthly === null || d.stipend_monthly === undefined ? "" : String(d.stipend_monthly)}
          />
          <FieldError name="stipend_monthly" />
        </label>
      </div>
      <label>
        Description
        <textarea
          name="description"
          maxLength={12000}
          defaultValue={String(d.description || "")}
        />
        <FieldError name="description" />
      </label>
      <div className="po-split">
        <label>
          Salary package (LPA)
          <input
            name="package_lpa"
            type="number"
            min="0"
            max="10000"
            step="any"
            required
            defaultValue={String(d.package_lpa ?? "")}
          />
          <FieldError name="package_lpa" />
        </label>
        <label>
          Passing-out batch
          <select
            aria-label="Passing-out batch"
            name="batch"
            required
            defaultValue={String(d.batch || "")}
          >
            <option value="">Select batch</option>
            {options.batches.map((batch) => (
              <option key={batch}>{batch}</option>
            ))}
          </select>
          <FieldError name="batch" />
        </label>
        {existing ? (
          <>
            <label>
              Status
              <select name="status" defaultValue={String(d.status || "upcoming")}>
                {/* Both stored values, upcoming and ongoing, are a drive in progress; a saved drive keeps its own. */}
                <option value={d.status === "upcoming" ? "upcoming" : "ongoing"}>In progress</option>
                <option value="completed">Completed</option>
                <option value="cancelled">Cancelled</option>
              </select>
            </label>
            <label>
              Reason for reopening
              <input name="reopen_reason" maxLength={500} placeholder="Only when moving the status back" />
              <small className="po-note">
                Moving a completed or cancelled drive back to In progress reopens it and needs a reason. Cancelling
                revokes offers students have not answered and tells them; accepted offers must be revoked first. To pause a drive, use
                Put this drive on hold on its page. On a company someone owns, only the owner or the Chief can cancel, reopen
                or unpublish.
              </small>
            </label>
          </>
        ) : (
          <input type="hidden" name="status" value="upcoming" />
        )}
        <label>
          Minimum CGPA
          <input
            name="min_cgpa"
            type="number"
            min="0"
            max="10"
            step="any"
            required
            defaultValue={String(d.min_cgpa ?? options.policy.minimumCgpa)}
          />
          <FieldError name="min_cgpa" />
        </label>
        <label>
          Maximum current backlogs
          <input
            name="max_backlogs"
            type="number"
            min="0"
            max="100"
            step="1"
            required
            defaultValue={String(d.max_backlogs ?? 0)}
          />
          <FieldError name="max_backlogs" />
        </label>
        <label>
          Minimum attendance % · optional
          <input
            name="min_attendance"
            type="number"
            min="0"
            max="100"
            step="any"
            placeholder="No limit"
            defaultValue={
              d.min_attendance === null || d.min_attendance === undefined
                ? ""
                : String(d.min_attendance)
            }
          />
          <FieldError name="min_attendance" />
        </label>
        <label>
          Drive date
          <DateInput name="drive_date" defaultValue={String(d.drive_date || "")} />
          <FieldError name="drive_date" />
        </label>
        <label>
          Registration deadline
          <DateInput name="registration_deadline" defaultValue={String(d.registration_deadline || "")} />
          <FieldError name="registration_deadline" />
        </label>
      </div>
      <BranchPicker
        branches={options.departments.filter((v) => v !== "__missing__")}
        initial={Array.isArray(d.branches) ? d.branches.map(String) : []}
      />
      <FieldError name="branches" />
      <input type="hidden" name="published_present" value="1"/>
      <label className="po-publish">
        <input type="checkbox" name="published" value="true" defaultChecked={!!d.published}/>
        <span>
          <strong>Publish to students</strong>
          <small>
            Students in this batch who meet every limit above (minimum CGPA, current backlogs, branches,
            attendance and the upward-only offer rule) are notified. Leave it unticked to save a draft that
            no student sees.
          </small>
        </span>
      </label>
      <fieldset className="po-notify-via">
        <legend>Notify students by</legend>
        {([
          ["both", "Dashboard and email"],
          ["app", "Dashboard only"],
          ["email", "Email only"],
        ] as const).map(([value, title]) => (
          <label key={value} className="po-checkbox">
            <input type="radio" name="notify_via" value={value} defaultChecked={String(d.notify_via || "both") === value} />
            {title}
          </label>
        ))}
        <small className="erp-muted">
          Applies to every notice about this drive: new drive, registration, round schedules and results, offers and
          changes. With email only, a student without an email on record, or who turned placement emails off, still gets
          it in the dashboard.
        </small>
      </fieldset>
      <p className="po-note">
        While a drive is published, every save re-checks eligibility: students who now qualify are
        notified, students who no longer qualify are told, and those already notified or registered
        hear when the date, deadline, package, rounds or other details change.
      </p>
      <label>Location<input name="location" defaultValue={String(d.location||'')} maxLength={200}/></label>
      <label>Required skills<input name="skills" defaultValue={String(d.skills||'')} maxLength={2000}/></label>
      <label>Required documents<input name="required_documents" defaultValue={String(d.required_documents||'')} maxLength={2000}/></label>
      <label>Original drive PDF URL<input type="url" name="original_pdf_url" defaultValue={String(d.original_pdf_url||'')} placeholder="https://…"/><FieldError name="original_pdf_url" /></label>
      <div data-field="rounds">
        <RoundsInput
          initial={Array.isArray(d.rounds) ? d.rounds.map(String) : undefined}
        />
        <FieldError name="rounds" />
      </div>
      <p className="po-note">
        Company, batch and round order are locked once registration starts.
        Interest override never bypasses academic, branch, deadline or
        upward-only restrictions.
      </p>
    </ChangeForm>
  );
}

const NEW_COMPANY = "__new__";

/**
 * The drive's company: one from the directory, or (new drives only) a new
 * company typed by name. A new company is added to the Companies list when the
 * drive is saved; the same name in any case reuses the existing company.
 */
function CompanyField({
  companies,
  existing,
  defaultValue,
  defaultName,
  onCompanyChange,
}: {
  companies: Row[];
  existing: boolean;
  defaultValue: string;
  defaultName: string;
  onCompanyChange?: (companyId: string) => void;
}) {
  const [choice, setChoice] = useState(defaultValue || (!existing && (defaultName || !companies.length) ? NEW_COMPANY : ""));
  const isNew = choice === NEW_COMPANY;
  const pickExisting = () => {
    setChoice("");
  };
  return (
    <div className="po-company-field">
      {/* A new company comes first, set apart from the list of existing ones. */}
      {!existing && (
        <div className="po-company-new">
          <button type="button" className={isNew ? "erp-primary" : "erp-secondary"} aria-pressed={isNew}
            onClick={() => (isNew ? pickExisting() : setChoice(NEW_COMPANY))}>
            {isNew ? "Choose an existing company instead" : "+ New company"}
          </button>
          {!isNew && <small className="erp-muted">Not in the list below? Add it here.</small>}
        </div>
      )}
      {isNew ? (
        <label>
          New company name
          <input name="company_name" required maxLength={200} defaultValue={defaultName} autoFocus={!defaultName} />
          <small className="erp-muted">Added to the Companies list when you save this drive.</small>
          <FieldError name="company_name" />
        </label>
      ) : (
        <label>
          Company
          <select
            aria-label="Company"
            name="company_id"
            value={choice}
            required
            onChange={(e) => {
              const value = e.currentTarget.value;
              setChoice(value);
              onCompanyChange?.(value);
            }}
          >
            <option value="">Select company</option>
            {companies.map((c) => (
              <option key={String(c.id)} value={String(c.id)}>
                {text(c.name)}
              </option>
            ))}
          </select>
          <FieldError name="company_id" />
        </label>
      )}
    </div>
  );
}
