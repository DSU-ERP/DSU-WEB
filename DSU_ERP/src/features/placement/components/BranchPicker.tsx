"use client";
import { useId, useMemo, useState } from "react";
import { Search } from "lucide-react";

/**
 * Permitted branches for a drive: every branch (the default, no limit), or a
 * chosen few picked from a searchable checklist. Sends one "branches" value per
 * chosen branch; none means every branch.
 */
export function BranchPicker({ branches, initial = [] }: { branches: string[]; initial?: string[] }) {
  const id = useId();
  // A saved branch that is no longer in the list stays visible and chosen.
  const all = useMemo(() => [...new Set([...branches, ...initial])].sort((a, b) => a.localeCompare(b)), [branches, initial]);
  const [limited, setLimited] = useState(initial.length > 0);
  const [chosen, setChosen] = useState<Set<string>>(() => new Set(initial));
  const [filter, setFilter] = useState("");
  const shown = filter.trim() ? all.filter((b) => b.toLowerCase().includes(filter.trim().toLowerCase())) : all;
  const toggle = (branch: string) =>
    setChosen((current) => {
      const next = new Set(current);
      if (next.has(branch)) next.delete(branch);
      else next.add(branch);
      return next;
    });
  const setShown = (on: boolean) =>
    setChosen((current) => {
      const next = new Set(current);
      for (const b of shown) if (on) next.add(b); else next.delete(b);
      return next;
    });

  return (
    <fieldset className="po-branches" data-field="branches" aria-describedby={`${id}-count`}>
      <legend>Permitted branches</legend>
      <div className="po-branches-mode">
        <label className="po-branches-option">
          <input type="radio" name="_branches_mode" value="all" checked={!limited} onChange={() => setLimited(false)} />
          <span>
            <strong>All branches</strong>
            <small>Students of every branch can apply</small>
          </span>
        </label>
        <label className="po-branches-option">
          <input type="radio" name="_branches_mode" value="only" checked={limited} onChange={() => setLimited(true)} />
          <span>
            <strong>Only selected branches</strong>
            <small>Pick the branches the company accepts</small>
          </span>
        </label>
      </div>

      {limited && (
        <div className="po-branches-pick">
          <div className="po-branches-tools">
            <label className="po-branches-search">
              <Search size={15} aria-hidden="true" />
              <span className="erp-visually-hidden">Find a branch</span>
              <input type="search" value={filter} onChange={(e) => setFilter(e.currentTarget.value)} placeholder="Find a branch" />
            </label>
            <button type="button" className="po-branches-link" onClick={() => setShown(true)} disabled={!shown.length}>
              {filter.trim() ? "Select these" : "Select all"}
            </button>
            <button type="button" className="po-branches-link" onClick={() => setShown(false)} disabled={!chosen.size}>
              {filter.trim() ? "Clear these" : "Clear"}
            </button>
            <span className="po-branches-count" id={`${id}-count`} aria-live="polite">
              {chosen.size} of {all.length} selected
            </span>
          </div>
          {shown.length ? (
            <div className="po-branches-grid">
              {shown.map((b) => (
                <label key={b} className="po-branch">
                  <input type="checkbox" checked={chosen.has(b)} onChange={() => toggle(b)} />
                  <span>{b}</span>
                </label>
              ))}
            </div>
          ) : (
            <p className="po-branches-none">No branch matches “{filter.trim()}”.</p>
          )}
        </div>
      )}
      {/* What is sent: only when limited, one value per chosen branch (filtered-out ones too). */}
      {limited && [...chosen].map((b) => <input key={b} type="hidden" name="branches" value={b} />)}
    </fieldset>
  );
}
