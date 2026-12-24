"use client";
import { useRef, useState, useTransition } from "react";
import { Trash2 } from "lucide-react";
import { deleteFromList } from "@/app/placement/actions";

/**
 * Delete button for a row of the Companies or Drives list. Opens a
 * confirmation dialog; the record is deleted only after "Delete" is pressed.
 */
export function DeleteRowButton({
  kind,
  id,
  name,
  drives = 0,
  students = 0,
}: {
  kind: "company" | "drive";
  id: string;
  name: string;
  /** Drives erased with a company. */
  drives?: number;
  /** Registered students: their records are erased and they are told. */
  students?: number;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const close = () => {
    if (pending) return;
    dialog.current?.close();
    setError("");
  };
  const linked =
    kind === "company"
      ? `${drives === 1 ? "its 1 drive" : drives > 1 ? `all ${drives} of its drives` : "its drives"}, registrations, round results, offers and outreach`
      : "its registrations, round results and offers";
  return (
    <>
      <button
        type="button"
        className="po-row-delete"
        aria-label={`Delete ${kind} ${name}`}
        title={`Delete ${kind}`}
        onClick={() => dialog.current?.showModal()}
      >
        <Trash2 size={14} aria-hidden="true" />
        Delete
      </button>
      <dialog
        ref={dialog}
        className="po-confirm"
        aria-labelledby={`po-confirm-${id}`}
        onCancel={(e) => {
          if (pending) e.preventDefault();
          else setError("");
        }}
      >
        <h2 id={`po-confirm-${id}`}>Delete {kind === "company" ? "company" : "drive"}?</h2>
        <p>
          <strong>{name}</strong> will be permanently deleted, together with {linked}. This cannot be undone.
        </p>
        {kind === "company" && <p>To delete a single drive, use the Drives page instead.</p>}
        {students > 0 && (
          <p className="po-delete-warning" role="note">
            {students === 1 ? "1 student is" : `${students} students are`} registered for {kind === "company" ? "its drives" : "this drive"}. Their
            applications, round results and offers will be erased, and each student with an open application is told the drive was removed. To keep their
            records, {kind === "company" ? "deactivate the company" : "cancel the drive"} instead.
          </p>
        )}
        {error && (
          <p className="erp-form-error" role="alert">
            {error}
          </p>
        )}
        <div className="po-confirm-actions">
          <button type="button" className="erp-secondary" onClick={close} disabled={pending} autoFocus>
            Cancel
          </button>
          <button
            type="button"
            className="po-danger"
            disabled={pending}
            onClick={() =>
              start(async () => {
                const result = await deleteFromList(kind, id);
                if (result.error) {
                  setError(result.error);
                  return;
                }
                dialog.current?.close();
              })
            }
          >
            {pending ? "Deleting…" : "Delete"}
          </button>
        </div>
      </dialog>
    </>
  );
}
