"use client";
import { createContext, startTransition, useActionState, useContext, useEffect, useId, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { DateField } from "@/shared/dates/DateField";
import { changePlacement, type MutationState } from "@/app/placement/actions";
import { submitDriveChange } from "@/app/placement/approvals/actions";
import type { Row } from "@/features/placement/lib/types";
import { academicYearFor, validateDrive, type FieldProblem, type FormValues } from "@/features/placement/lib/drive-form";

/** Checks run in the browser before a form is sent, by form kind. */
const VALIDATORS: Record<string, (values: FormValues) => FieldProblem[]> = { drive: validateDrive };
const ProblemsContext = createContext<FieldProblem[]>([]);

/** The message for one field, shown under it after a failed Save. */
export function FieldError({ name }: { name: string }) {
  const problem = useContext(ProblemsContext).find((p) => p.field === name);
  return problem ? <span className="po-field-error" id={`po-error-${name}`}>{problem.message}</span> : null;
}

function formValues(form: HTMLFormElement): FormValues {
  const data = new FormData(form), values: FormValues = {};
  for (const key of new Set(data.keys())) {
    const all = data.getAll(key).filter((v): v is string => typeof v === "string");
    values[key] = all.length > 1 ? all : all[0];
  }
  return values;
}

/** The control to focus for a field: a marked wrapper's first input, or the named element. */
function fieldControl(form: HTMLFormElement, field: string): HTMLElement | null {
  const wrapper = form.querySelector<HTMLElement>(`[data-field="${field}"]`);
  if (wrapper) return wrapper.matches("input,select,textarea,button") ? wrapper : wrapper.querySelector<HTMLElement>("input:not([type=hidden]),select,textarea,button");
  const named = form.elements.namedItem(field);
  return named instanceof HTMLElement && !(named instanceof HTMLInputElement && named.type === "hidden") ? named : null;
}

export function ChangeForm({
  action,
  base = {},
  children,
  submit = "Save",
  destination,
  destructive = false,
  validate,
  onSaved,
  confirm,
}: {
  action: string;
  base?: Row;
  children?: React.ReactNode;
  submit?: string;
  destination?: string;
  destructive?: boolean;
  /** Check the fields in the browser first and name each problem (see VALIDATORS). */
  validate?: keyof typeof VALIDATORS;
  /** Called once after a successful save, for example to close an inline editor. */
  onSaved?: () => void;
  /** Ask before sending, for example when the change notifies students. */
  confirm?: { title: string; body: React.ReactNode; yes: string };
}) {
  const router = useRouter(),
    // Held in a ref so a new callback each render never re-runs the save effect.
    saved = useRef(onSaved),
    request = useRef<{ key: string; payload: string } | null>(null),
    formRef = useRef<HTMLFormElement>(null),
    summaryRef = useRef<HTMLDivElement>(null),
    confirmRef = useRef<HTMLDialogElement>(null),
    waiting = useRef<FormData | null>(null);
  const [problems, setProblems] = useState<FieldProblem[]>([]);
  const [state, dispatch, pending] = useActionState(
    async (prev: MutationState, form: FormData) => {
      const payload: Row = { ...base };
      for (const [key, value] of form.entries())
        // "_" fields only steer the form (such as the branch mode); they are not saved.
        if (typeof value === "string" && !key.startsWith("$ACTION_") && !key.startsWith("_"))
          payload[key] = value;
      for (const key of ["branches", "student_ids", "registration_ids"])
        if (form.has(key)) payload[key] = form.getAll(key).map(String);
      if (form.has("rounds"))
        payload.rounds = String(form.get("rounds"))
          .split("\n")
          .map((v) => v.trim())
          .filter(Boolean);
      if (form.has("job_categories_present")) {
        payload.job_categories = form.getAll("job_categories").map(String);
        delete payload.job_categories_present;
      }
      if (form.has("published_present")) {
        payload.published = form.has("published");
        delete payload.published_present;
      }
      if (form.has("active_present")) {
        payload.active = form.has("active");
        delete payload.active_present;
      }
      if (form.has("override_interest")) payload.override_interest = true;
      // Drives: the academic year follows from the passing-out batch.
      if (validate === "drive" && !payload.academic_year)
        payload.academic_year = academicYearFor(String(payload.batch || ""));
      const serialized = JSON.stringify(payload);
      if (request.current?.payload !== serialized)
        request.current = { key: crypto.randomUUID(), payload: serialized };
      const data = new FormData();
      data.set("action", action);
      data.set("request_id", request.current.key);
      data.set("payload", serialized);
      if (destructive && destination && !destination.includes(":id"))
        data.set("redirect", destination);
      const result = await changePlacement(prev, data);
      if (!result.error) request.current = null;
      return result;
    },
    { error: "" },
  );
  useEffect(() => {
    saved.current = onSaved;
  });
  useEffect(() => {
    if (state.success) {
      // A saved form starts fresh, as before; a failed one keeps every entry.
      formRef.current?.reset();
      // The save's answer already carries this page refreshed (the action
      // revalidates it), so only navigate when the record lives elsewhere.
      const to = destination?.replace(":id", state.id || "");
      if (to && to !== window.location.pathname) router.push(to);
      saved.current?.();
    }
  }, [state, destination, router]);
  // Mark each problem field so it is outlined and read out with its message.
  useEffect(() => {
    const form = formRef.current;
    if (!form) return;
    for (const el of form.querySelectorAll("[aria-invalid=true]")) {
      el.removeAttribute("aria-invalid");
      el.removeAttribute("aria-describedby");
    }
    for (const p of problems) {
      const el = fieldControl(form, p.field);
      el?.setAttribute("aria-invalid", "true");
      el?.setAttribute("aria-describedby", `po-error-${p.field}`);
    }
  }, [problems]);
  const submitForm = (event: React.FormEvent<HTMLFormElement>) => {
    // Sending the data ourselves keeps every entry in place when the save fails.
    event.preventDefault();
    const form = event.currentTarget;
    if (validate) {
      const found = VALIDATORS[validate](formValues(form));
      setProblems(found);
      if (found.length) {
        requestAnimationFrame(() => summaryRef.current?.focus());
        return;
      }
    }
    const data = new FormData(form);
    if (confirm) {
      waiting.current = data;
      confirmRef.current?.showModal();
      return;
    }
    startTransition(() => dispatch(data));
  };
  const confirmed = () => {
    const data = waiting.current;
    waiting.current = null;
    confirmRef.current?.close();
    if (data) startTransition(() => dispatch(data));
  };
  const titleId = useId();
  // Fixing a field clears its message.
  const clearProblem = (event: React.FormEvent<HTMLFormElement>) => {
    if (!problems.length) return;
    const target = event.target as HTMLElement;
    const field = target.closest<HTMLElement>("[data-field]")?.dataset.field || (target as HTMLInputElement).name;
    if (field && problems.some((p) => p.field === field)) setProblems(problems.filter((p) => p.field !== field));
  };
  const jump = (field: string) => {
    const el = formRef.current && fieldControl(formRef.current, field);
    el?.scrollIntoView({ block: "center", behavior: "smooth" });
    el?.focus({ preventScroll: true });
  };
  return (
    <>
    <form ref={formRef} onSubmit={submitForm} onInput={clearProblem} onChange={clearProblem} className="po-form" noValidate={!!validate}>
      <ProblemsContext.Provider value={problems}>
      <fieldset disabled={pending}>
        {children}
        {problems.length > 0 && (
          <div className="po-form-problems" role="alert" tabIndex={-1} ref={summaryRef}>
            <p>
              {problems.length === 1 ? "1 field needs attention" : `${problems.length} fields need attention`} before this can be saved:
            </p>
            <ul>
              {problems.map((p) => (
                <li key={p.field}>
                  <button type="button" onClick={() => jump(p.field)}>{p.label}</button>: {p.message}
                </li>
              ))}
            </ul>
          </div>
        )}
        <div className="po-form-actions">
          <button className={destructive ? "po-danger" : "erp-primary"}>
            {pending ? "Saving…" : submit}
          </button>
          <p
            role="status"
            aria-live="polite"
            className={state.error ? "erp-form-error" : "erp-muted"}
          >
            {state.error || state.success}
          </p>
        </div>
        {state.approval && <SubmitChange approval={state.approval} />}
      </fieldset>
      </ProblemsContext.Provider>
    </form>
    {confirm && (
      <dialog ref={confirmRef} className="po-confirm" aria-labelledby={titleId} onClose={() => { waiting.current = null; }}>
        <h2 id={titleId}>{confirm.title}</h2>
        <p>{confirm.body}</p>
        <div className="po-confirm-actions">
          <button type="button" className="erp-secondary" onClick={() => confirmRef.current?.close()} autoFocus>
            Cancel
          </button>
          <button type="button" className="erp-primary" onClick={confirmed}>
            {confirm.yes}
          </button>
        </div>
      </dialog>
    )}
    </>
  );
}

/** A date field whose whole box (and its label) opens the calendar, not only the small icon. */
/** A form date, typed or picked as dd/mm/yyyy; the form sends yyyy-mm-dd. */
export function DateInput(props: { name: string; defaultValue?: string; min?: string; max?: string; required?: boolean }) {
  return <DateField {...props} className="po-date-input" />;
}

/** A live drive's edit that needs the company owner's approval. */
function SubmitChange({ approval }: { approval: NonNullable<MutationState["approval"]> }) {
  const router = useRouter();
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  return (
    <div className="own-note">
      <p>Nothing was changed. You can send this edit to the owner; it goes live only if they approve it.</p>
      <label className="cp-inline-field">
        Note for the owner (optional)
        <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={2000} />
      </label>
      {error && <p className="erp-form-error" role="alert">{error}</p>}
      <button
        type="button"
        className="erp-secondary"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          setError("");
          try {
            const result = await submitDriveChange(approval.driveId, approval.changes, note);
            if (!result.ok) return setError(result.error);
            router.push(`/placement/approvals/${result.data.id}`);
          } catch {
            setError("That could not be sent. Try again.");
          } finally {
            setBusy(false);
          }
        }}
      >
        {busy ? "Sending…" : "Submit the change for approval"}
      </button>
    </div>
  );
}
export function RoundsInput({
  initial = ["Assessment", "Interview"],
}: {
  initial?: string[];
}) {
  const [rounds, setRounds] = useState(initial);
  const move = (index: number, delta: number) => {
    setRounds((old) => {
      const next = [...old];
      [next[index], next[index + delta]] = [next[index + delta], next[index]];
      return next;
    });
  };
  return (
    <div className="po-round-editor">
      <span className="po-field-label">Recruitment rounds, in order</span>
      <input type="hidden" name="rounds" value={rounds.join("\n")} />
      {rounds.map((round, index) => (
        <div key={index}>
          <span>{index + 1}.</span>
          <input
            aria-label={`Round ${index + 1} name`}
            value={round}
            maxLength={100}
            required
            onChange={(e) =>
              setRounds((old) =>
                old.map((v, i) => (i === index ? e.target.value : v)),
              )
            }
          />
          <button
            type="button"
            disabled={index === 0}
            onClick={() => move(index, -1)}
            aria-label={`Move round ${index + 1} up`}
          >
            ↑
          </button>
          <button
            type="button"
            disabled={index === rounds.length - 1}
            onClick={() => move(index, 1)}
            aria-label={`Move round ${index + 1} down`}
          >
            ↓
          </button>
          <button
            type="button"
            disabled={rounds.length === 1}
            onClick={() =>
              setRounds((old) => old.filter((_, i) => i !== index))
            }
          >
            Remove
          </button>
        </div>
      ))}
      <button
        type="button"
        className="erp-secondary"
        disabled={rounds.length >= 20}
        onClick={() => setRounds((old) => [...old, ""])}
      >
        Add round
      </button>
    </div>
  );
}
export function Refresh() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  return (
    <button
      type="button"
      className="erp-secondary"
        disabled={pending}
        aria-busy={pending}
        onClick={() => startTransition(() => router.refresh())}
    >
        {pending ? "Refreshing…" : "Refresh ↻"}
    </button>
  );
}
export function DeleteRecord({
  kind,
  record,
  back,
  students = 0,
}: {
  kind: "company" | "drive";
  record: Row;
  back: string;
  /** Registered students on a drive: their records are erased and they are told. */
  students?: number;
}) {
  const name = String(record.name || record.title);
  return (
    <details className="po-delete">
      <summary>Delete {kind} and associated records</summary>
      <p>
        This permanently removes this {kind} and its {kind === "company" ? "drives, " : ""}
        registrations, round results and offers. Type <strong>{name}</strong> to
        confirm.
      </p>
      {students > 0 && (
        <p className="po-delete-warning" role="note">
          {students === 1 ? "1 student is" : `${students} students are`} registered for {kind === "company" ? "its drives" : "this drive"}. Their
          applications, round results and offers will be erased, and each student with an open application is told the drive was removed. To keep
          their records, {kind === "company" ? "deactivate the company" : "cancel the drive"} instead.
        </p>
      )}
      <ChangeForm
        action={`${kind}.delete`}
        base={{ id: record.id, revision: record.revision }}
        destination={back}
        destructive
        submit={`Delete ${kind}`}
      >
        <label>
          Confirmation
          <input name="confirmation" required autoComplete="off" />
        </label>
      </ChangeForm>
    </details>
  );
}
