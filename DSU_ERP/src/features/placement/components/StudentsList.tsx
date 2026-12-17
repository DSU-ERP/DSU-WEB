"use client";
import { useEffect, useRef } from "react";

/**
 * The drive's student list, closed until the officer opens "View students
 * list". It starts open while a search, filter or page is chosen, so paging
 * through the list keeps it open, and opens when a link points at it.
 */
export function StudentsList({
  id,
  open,
  total,
  children,
}: {
  id: string;
  open: boolean;
  total: number;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const reveal = () => {
      if (window.location.hash !== `#${id}` || !ref.current) return;
      ref.current.open = true;
      ref.current.scrollIntoView({ block: "start" });
    };
    reveal();
    window.addEventListener("hashchange", reveal);
    return () => window.removeEventListener("hashchange", reveal);
  }, [id]);
  return (
    <details ref={ref} id={id} className="erp-panel po-students-list po-anchor" open={open}>
      <summary>
        <span className="po-students-list-title">View students list</span>
        <span className="po-students-list-meta">
          {total.toLocaleString("en-IN")} {total === 1 ? "student" : "students"} · search, filter, select and act
        </span>
      </summary>
      <div className="po-students-list-body">{children}</div>
    </details>
  );
}
