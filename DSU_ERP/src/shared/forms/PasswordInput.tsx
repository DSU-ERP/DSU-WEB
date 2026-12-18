"use client";
import { useState, type InputHTMLAttributes } from "react";
import { Eye, EyeOff } from "lucide-react";

/** A password box with an eye button that shows or hides what was typed. */
export function PasswordInput(props: Omit<InputHTMLAttributes<HTMLInputElement>, "type">) {
  const [reveal, setReveal] = useState(false);
  return (
    <span className="erp-password">
      <input {...props} type={reveal ? "text" : "password"} />
      <button type="button" className="erp-reveal" onClick={() => setReveal((v) => !v)}
        aria-label={reveal ? "Hide password" : "Show password"} aria-pressed={reveal}>
        {reveal ? <EyeOff size={18} strokeWidth={1.5} aria-hidden="true" /> : <Eye size={18} strokeWidth={1.5} aria-hidden="true" />}
      </button>
    </span>
  );
}
