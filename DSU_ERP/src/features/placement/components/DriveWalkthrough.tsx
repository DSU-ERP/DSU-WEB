"use client";
import { useState } from "react";
import { ArrowLeft, ArrowRight, Check } from "lucide-react";

export type WalkthroughStep = {
  key: string;
  title: string;
  /** What this step is for, in one sentence. */
  about: string;
  /** Where it stands now, from the drive's live figures. */
  status: string;
  done: boolean;
  action: { label: string; href: string };
};

/**
 * The drive's steps in order: each shows whether it is done, what it is for
 * and a button that goes straight to it. Back and Next move through the
 * steps; the first unfinished one is open when the page loads.
 */
export function DriveWalkthrough({ steps }: { steps: WalkthroughStep[] }) {
  const first = steps.findIndex((s) => !s.done);
  const [at, setAt] = useState(first === -1 ? steps.length - 1 : first);
  const step = steps[at];
  const done = steps.filter((s) => s.done).length;
  return (
    <section className="erp-panel po-walk" aria-labelledby="po-walk-title">
      <header className="po-walk-head">
        <h2 id="po-walk-title">Drive walkthrough</h2>
        <span className="erp-muted">{done} of {steps.length} steps done</span>
      </header>
      <ol className="po-walk-steps">
        {steps.map((s, i) => (
          <li key={s.key} data-state={i === at ? "current" : s.done ? "done" : "todo"}>
            <button type="button" onClick={() => setAt(i)} aria-current={i === at ? "step" : undefined}>
              <span className="po-walk-mark" aria-hidden="true">{s.done ? <Check size={13} /> : i + 1}</span>
              <span className="po-walk-label">{s.title}</span>
            </button>
          </li>
        ))}
      </ol>
      <div className="po-walk-card" aria-live="polite">
        <p className="po-walk-step">Step {at + 1} of {steps.length}{step.done ? " · Done" : ""}</p>
        <h3>{step.title}</h3>
        <p>{step.about}</p>
        <p className="po-walk-status">{step.status}</p>
        <div className="po-walk-actions">
          <a className="erp-primary" href={step.action.href}>{step.action.label}</a>
          <span className="po-walk-nav">
            <button type="button" className="erp-secondary" disabled={at === 0} onClick={() => setAt(at - 1)}>
              <ArrowLeft size={14} aria-hidden="true" /> Back
            </button>
            <button type="button" className="erp-secondary" disabled={at === steps.length - 1} onClick={() => setAt(at + 1)}>
              Next <ArrowRight size={14} aria-hidden="true" />
            </button>
          </span>
        </div>
      </div>
    </section>
  );
}
