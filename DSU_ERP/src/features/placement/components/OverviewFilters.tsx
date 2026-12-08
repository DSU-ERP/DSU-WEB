"use client";
import { useTransition } from "react";
import { useRouter } from "next/navigation";
import type { Query, Report } from "../lib/types";
import { LiveFilterForm } from "./LiveFilterForm";

/** Insights filters. The batch select has no empty option: without a batch in
 * the URL the page picks the default batch, and "All batches" is batch=all. */
export function OverviewFilters({query, batchChoice, options, path = "/placement/insights"}:{query:Query;batchChoice:string;options:Report["options"];path?:string}) {
  const router=useRouter();
  const [pending, startTransition]=useTransition();
  const navigate=(params:URLSearchParams)=>startTransition(()=>router.push(`${path}${params.size?`?${params}`:""}`,{scroll:false}));
  return <section className="po-overview-toolbar" aria-label="Cohort filters" aria-busy={pending}>
    <LiveFilterForm action={path}>
      <label>Student name or USN<input name="search" defaultValue={query.search||""} placeholder="Search name or USN" maxLength={100}/></label>
      <label>Passing-out batch<select key={batchChoice} aria-label="Passing-out batch" name="batch" defaultValue={batchChoice}><option value="all">All batches</option>{options.batches.map(v=><option key={v} value={v}>{v}</option>)}</select></label>
      <label>Branch<select aria-label="Branch" name="department" defaultValue={query.department||""}><option value="">All branches</option>{options.departments.map(v=><option key={v} value={v}>{v}</option>)}</select></label>
      <button type="button" className="erp-secondary" disabled={pending} onClick={()=>navigate(new URLSearchParams())}>Clear</button>
    </LiveFilterForm>
    <div className="po-filter-scope" role="status">{pending?"Updating…":`Showing ${query.batch?`batch ${query.batch}`:"all batches"} · ${query.department||"all branches"}${query.search?` · Search: ${query.search}`:""}`}</div>
  </section>;
}

/** Home's only filter: the passing-out batch, applied as soon as it changes. */
export function BatchPicker({batch, batches}:{batch?:string;batches:string[]}) {
  const router=useRouter();
  const [pending, startTransition]=useTransition();
  return <label className="po-batch-picker" aria-busy={pending}>
    <span>Batch</span>
    <select aria-label="Passing-out batch" value={batch||""} disabled={pending} onChange={e=>{
      const value=e.currentTarget.value;
      startTransition(()=>router.push(`/placement/overview${value?`?batch=${encodeURIComponent(value)}`:""}`,{scroll:false}));
    }}>
      <option value="">All batches</option>
      {batches.map(v=><option key={v} value={v}>{v}</option>)}
    </select>
  </label>;
}
