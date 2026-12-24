"use client";
import { useEffect, useRef, useTransition } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

const TYPING_DELAY_MS = 300;

/**
 * A GET filter form that applies itself: the table updates shortly after the
 * officer stops typing, and at once when a select changes. There is no Apply
 * button. Pressing Enter still applies straight away. Filters always return
 * to the first page. Without JavaScript it is still a plain GET form.
 */
export function LiveFilterForm({
  action,
  className = "po-filters",
  label,
  children,
}: {
  action: string;
  className?: string;
  label?: string;
  children: React.ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const form = useRef<HTMLFormElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [pending, start] = useTransition();

  const apply = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    if (!form.current) return;
    const params = new URLSearchParams();
    for (const [key, value] of new FormData(form.current)) {
      const text = String(value).trim();
      if (text && key !== "page") params.append(key, text);
    }
    const next = `${action}${params.size ? `?${params}` : ""}`;
    const current = `${pathname}${searchParams.size ? `?${searchParams}` : ""}`;
    if (next !== current) start(() => router.replace(next, { scroll: false }));
  };

  // When the URL changes from elsewhere (Clear, a tab, Back), show its values,
  // except in the field being typed in, which is already ahead of the URL.
  useEffect(() => {
    const el = form.current;
    if (!el) return;
    for (const field of Array.from(el.elements)) {
      if (!(field instanceof HTMLInputElement || field instanceof HTMLSelectElement)) continue;
      if (!field.name || field.type === "hidden" || field.type === "checkbox" || field === document.activeElement) continue;
      const value = searchParams.get(field.name);
      if (value !== null) field.value = value;
      // A select without an "All" option goes back to its default choice.
      else if (field instanceof HTMLSelectElement) {
        if (field.dataset.default !== undefined) field.value = field.dataset.default;
        else if (Array.from(field.options).some((o) => o.value === "")) field.value = "";
      } else field.value = "";
    }
  }, [searchParams]);

  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  return (
    <form
      ref={form}
      action={action}
      className={className}
      role="search"
      aria-label={label}
      aria-busy={pending}
      onSubmit={(e) => {
        e.preventDefault();
        apply();
      }}
      onChange={(e) => {
        // Selects and checkboxes apply at once; text waits for typing to pause.
        if (!(e.target instanceof HTMLInputElement) || ["checkbox", "radio"].includes(e.target.type)) apply();
      }}
      onInput={(e) => {
        if (!(e.target instanceof HTMLInputElement) || ["checkbox", "radio", "hidden"].includes(e.target.type)) return;
        if (timer.current) clearTimeout(timer.current);
        timer.current = setTimeout(apply, TYPING_DELAY_MS);
      }}
    >
      {children}
    </form>
  );
}
