"use client";
import { type ReactNode, useId, useState } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";

/**
 * A table row whose details open in a full-width row underneath it, instead of
 * squeezing them into the last cell.
 */
export function ExpandableRow({ cells, detail, span }: { cells: ReactNode; detail: ReactNode; span: number }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <>
      <tr className={open ? "po-row-open" : undefined}>
        {cells}
        <td className="po-expand-cell">
          <button type="button" className="po-expand" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>
            {open ? "Collapse" : "Expand"} {open ? <ChevronUp size={14} aria-hidden /> : <ChevronDown size={14} aria-hidden />}
          </button>
        </td>
      </tr>
      {open ? (
        <tr className="po-detail-row" id={id}>
          <td colSpan={span}>
            <div className="po-detail-body">{detail}</div>
          </td>
        </tr>
      ) : null}
    </>
  );
}
