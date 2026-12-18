"use client";
import { useEffect, useRef, useState } from "react";
import { DateField } from "./DateField";

type Props = {
  /** Form field name: the value sent is yyyy-mm-ddThh:mm, as a datetime-local box would send. */
  name: string;
  required?: boolean;
  disabled?: boolean;
  "aria-label"?: string;
};

/**
 * A date (typed or picked as dd/mm/yyyy) and a time, sent to the form as one
 * yyyy-mm-ddThh:mm value. Cleared when its form is reset.
 */
export function DateTimeField({ name, required, disabled, ...aria }: Props) {
  const [day, setDay] = useState("");
  const [time, setTime] = useState("");
  const box = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const form = box.current?.closest("form");
    if (!form) return;
    const clear = () => {
      setDay("");
      setTime("");
    };
    form.addEventListener("reset", clear);
    return () => form.removeEventListener("reset", clear);
  }, []);

  const label = aria["aria-label"];
  return (
    <span ref={box} className="erp-datetime-field" style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
      <DateField value={day} onValueChange={setDay} required={required} disabled={disabled} aria-label={label ? `${label}: date` : undefined} />
      <input
        type="time"
        value={time}
        onChange={(e) => setTime(e.target.value)}
        required={required}
        disabled={disabled}
        aria-label={label ? `${label}: time` : "Time"}
        style={{ flex: "0 1 9rem" }}
      />
      <input type="hidden" name={name} value={day && time ? `${day}T${time}` : ""} />
    </span>
  );
}
