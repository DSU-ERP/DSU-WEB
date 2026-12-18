"use client";
import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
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
  students = 0,
}: {
  kind: "company" | "drive";
  id: string;
  name: string;
  /** Registered students on a drive: their records are erased and they are told. */
  students?: number;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const router = useRouter();
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const close = () => {
    if (pending) return;
    dialog.current?.close();
    setError("");
  };
  const linked =
    kind === "company"
      ? "its drives, registrations, round results and offers"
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
        {students > 0 && (
          <p className="po-delete-warning" role="note">
            {students === 1 ? "1 student is" : `${students} students are`} registered for this drive. Their applications, round
            results and offers will be erased, and each is told the drive was removed. To keep their records, cancel the drive instead.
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
                router.refresh();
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
