"use client";

import { useRef, useState } from "react";
import { announce } from "./select";

const decimals = (n: number) => (String(n).split(".")[1] ?? "").length;

/**
 * Number with − and + steppers (and the arrow keys). Keeps what is typed while typing, clamps to
 * min/max on blur. Submits a plain number string under `name`, like `<input type=number>`.
 */
export function NumberInput({
  id,
  name,
  defaultValue,
  value: controlled,
  onChange,
  min,
  max,
  step = 1,
  suffix,
  prefix,
  placeholder,
  disabled,
  required,
  form,
  "aria-describedby": describedBy,
  "aria-invalid": invalid,
  "aria-label": ariaLabel,
}: {
  id?: string;
  name?: string;
  defaultValue?: number | string | null;
  value?: number | string;
  onChange?: (value: string) => void;
  min?: number;
  max?: number;
  step?: number;
  suffix?: string;
  prefix?: string;
  placeholder?: string;
  disabled?: boolean;
  required?: boolean;
  form?: string;
  "aria-describedby"?: string;
  "aria-invalid"?: boolean;
  "aria-label"?: string;
}) {
  const [inner, setInner] = useState(defaultValue == null ? "" : String(defaultValue));
  const text = controlled === undefined ? inner : String(controlled);
  const ref = useRef<HTMLInputElement>(null);
  const set = (v: string) => {
    if (controlled === undefined) setInner(v);
    onChange?.(v);
  };
  const clamp = (n: number) => Math.min(max ?? Infinity, Math.max(min ?? -Infinity, n));
  const fix = (n: number) => Number(n.toFixed(Math.max(decimals(step), decimals(min ?? 0))));
  const bump = (dir: 1 | -1) => {
    const n = Number(text);
    const base = text.trim() === "" || Number.isNaN(n) ? (min ?? 0) : n;
    set(String(fix(clamp(base + dir * step))));
    requestAnimationFrame(() => announce(ref.current));
  };
  const n = Number(text);
  const atMin = min !== undefined && text !== "" && n <= min;
  const atMax = max !== undefined && text !== "" && n >= max;
  return (
    <div className="a-num-in" data-disabled={disabled || undefined}>
      <button type="button" className="a-num-step" tabIndex={-1} aria-hidden="true" disabled={disabled || atMin} onClick={() => bump(-1)}>
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" aria-hidden="true">
          <path d="M5 12h14" />
        </svg>
      </button>
      <span className="a-num-field">
        {prefix ? <span className="a-num-fix" aria-hidden="true">{prefix}</span> : null}
        <input
          ref={ref}
          id={id}
          name={name}
          form={form}
          className="input"
          inputMode={decimals(step) ? "decimal" : "numeric"}
          role="spinbutton"
          aria-valuemin={min}
          aria-valuemax={max}
          aria-valuenow={text === "" || Number.isNaN(n) ? undefined : n}
          aria-label={ariaLabel}
          aria-describedby={describedBy}
          aria-invalid={invalid || undefined}
          autoComplete="off"
          value={text}
          placeholder={placeholder}
          disabled={disabled}
          required={required}
          onChange={(e) => set(e.target.value.replace(/[^\d.\-]/g, ""))}
          onBlur={() => {
            if (text.trim() === "" || Number.isNaN(n)) return set(text.trim() === "" ? "" : String(min ?? 0));
            const c = fix(clamp(n));
            if (c !== n) set(String(c));
          }}
          onKeyDown={(e) => {
            if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
            e.preventDefault();
            bump(e.key === "ArrowUp" ? 1 : -1);
          }}
        />
        {suffix ? <span className="a-num-fix" aria-hidden="true">{suffix}</span> : null}
      </span>
      <button type="button" className="a-num-step" tabIndex={-1} aria-hidden="true" disabled={disabled || atMax} onClick={() => bump(1)}>
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" aria-hidden="true">
          <path d="M12 5v14M5 12h14" />
        </svg>
      </button>
    </div>
  );
}
