"use client";
import { useEffect, useId, useRef, useState } from "react";
import { CalendarDays } from "lucide-react";
import { formatDate, parseDate } from "./format";

type Props = {
  /** Form field name: the value sent is yyyy-mm-dd (what the servers expect). */
  name?: string;
  /** Controlled value, yyyy-mm-dd ("" for none). */
  value?: string;
  /** Uncontrolled starting value, yyyy-mm-dd. */
  defaultValue?: string;
  /** Called with yyyy-mm-dd, or "" when cleared or not a valid day yet. */
  onValueChange?: (iso: string) => void;
  min?: string;
  max?: string;
  required?: boolean;
  disabled?: boolean;
  id?: string;
  className?: string;
  "aria-label"?: string;
  "aria-invalid"?: boolean;
  "aria-describedby"?: string;
};

const iso = (v: string | undefined) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v.slice(0, 10)) ? v.slice(0, 10) : "");

/**
 * A date typed or picked as dd/mm/yyyy, whatever the browser's language. The
 * calendar button opens the browser's own picker; the form receives yyyy-mm-dd.
 */
export function DateField({ name, value, defaultValue, onValueChange, min, max, required, disabled, id, className, ...aria }: Props) {
  const controlled = value !== undefined;
  const [day, setDay] = useState(() => iso(controlled ? value : defaultValue));
  const [text, setText] = useState(() => (day ? formatDate(day) : ""));
  const [problem, setProblem] = useState("");
  const picker = useRef<HTMLInputElement>(null);
  const autoId = useId();
  const inputId = id ?? `date-${autoId}`;

  // A controlled value changed from outside: show it.
  useEffect(() => {
    if (!controlled) return;
    const next = iso(value);
    if (next !== day) {
      setDay(next);
      setText(next ? formatDate(next) : "");
      setProblem("");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  const commit = (next: string) => {
    setDay(next);
    onValueChange?.(next);
  };
  const check = (next: string) =>
    next && min && next < min ? `Choose ${formatDate(min)} or later.` : next && max && next > max ? `Choose ${formatDate(max)} or earlier.` : "";

  return (
    <span className={`erp-date-field ${className ?? ""}`.trim()}>
      <input
        {...aria}
        id={inputId}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        placeholder="dd/mm/yyyy"
        maxLength={10}
        value={text}
        required={required}
        disabled={disabled}
        aria-invalid={aria["aria-invalid"] || !!problem || undefined}
        onChange={(e) => {
          // Slashes are added while typing digits: 19122026 → 19/12/2026.
          let raw = e.target.value.replace(/[^\d/]/g, "");
          if (/^\d{3,}$/.test(raw.replace(/\//g, "")) && !raw.includes("/")) {
            const digits = raw.slice(0, 8);
            raw = [digits.slice(0, 2), digits.slice(2, 4), digits.slice(4)].filter(Boolean).join("/");
          }
          setText(raw);
          const parsed = parseDate(raw);
          if (parsed) {
            setProblem(check(parsed));
            commit(parsed);
          } else {
            setProblem("");
            if (day) commit("");
          }
        }}
        onBlur={() => {
          if (text && !parseDate(text)) setProblem("Enter the date as dd/mm/yyyy.");
        }}
      />
      <button
        type="button"
        className="erp-date-button"
        aria-label="Open calendar"
        disabled={disabled}
        onClick={() => {
          try {
            picker.current?.showPicker?.();
          } catch {
            picker.current?.focus();
          }
        }}
      >
        <CalendarDays size={16} aria-hidden="true" />
      </button>
      {/* The browser's calendar (hidden), and the yyyy-mm-dd value the form sends. */}
      <input
        ref={picker}
        className="erp-date-picker"
        type="date"
        tabIndex={-1}
        aria-hidden="true"
        name={name}
        value={day}
        min={min}
        max={max}
        disabled={disabled}
        onChange={(e) => {
          const next = e.target.value;
          setText(next ? formatDate(next) : "");
          setProblem(check(next));
          commit(next);
        }}
      />
      {problem && (
        <span className="erp-date-problem" role="alert">
          {problem}
        </span>
      )}
    </span>
  );
}
