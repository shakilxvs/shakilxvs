"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { announce } from "./select";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const LONG = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const DAYS = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"];

const pad = (n: number) => String(n).padStart(2, "0");
export const iso = (y: number, m: number, d: number) => `${y}-${pad(m + 1)}-${pad(d)}`;
const valid = (y: number, m: number, d: number) => {
  const t = new Date(Date.UTC(y, m, d));
  return t.getUTCFullYear() === y && t.getUTCMonth() === m && t.getUTCDate() === d;
};

/** "2026-01-02", "2/1/2026" (day first), "2 Jan 2026", "Jan 2 2026" → "2026-01-02", or null. */
export function parseDate(text: string): string | null {
  const t = text.trim().replace(/,/g, " ").replace(/\s+/g, " ");
  if (!t) return null;
  let m = t.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (m) return valid(+m[1], +m[2] - 1, +m[3]) ? iso(+m[1], +m[2] - 1, +m[3]) : null;
  m = t.match(/^(\d{1,2})[/.](\d{1,2})[/.](\d{4})$/);
  if (m) return valid(+m[3], +m[2] - 1, +m[1]) ? iso(+m[3], +m[2] - 1, +m[1]) : null;
  const mon = (s: string) => MONTHS.findIndex((x) => s.toLowerCase().startsWith(x.toLowerCase()));
  m = t.match(/^(\d{1,2}) ([A-Za-z]+) (\d{4})$/);
  if (m && mon(m[2]) >= 0) return valid(+m[3], mon(m[2]), +m[1]) ? iso(+m[3], mon(m[2]), +m[1]) : null;
  m = t.match(/^([A-Za-z]+) (\d{1,2}) (\d{4})$/);
  if (m && mon(m[1]) >= 0) return valid(+m[3], mon(m[1]), +m[2]) ? iso(+m[3], mon(m[1]), +m[2]) : null;
  return null;
}

export const formatDate = (v: string) => {
  const m = v.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return m ? `${+m[3]} ${MONTHS[+m[2] - 1]} ${m[1]}` : v;
};

/** Today in Dhaka, where the business runs. */
const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Dhaka" }).format(new Date());

/**
 * Date field with a calendar. Type a date in any common form, or pick one. Submits YYYY-MM-DD under
 * `name` (what `<input type=date>` sent), or "" when empty.
 */
export function DateInput({
  id,
  name,
  defaultValue,
  value: controlled,
  onChange,
  min,
  max,
  disabled,
  required,
  form,
  placeholder = "Pick a date",
  "aria-describedby": describedBy,
  "aria-invalid": invalid,
  "aria-label": ariaLabel,
}: {
  id?: string;
  name?: string;
  defaultValue?: string | null;
  value?: string;
  onChange?: (value: string) => void;
  min?: string;
  max?: string;
  disabled?: boolean;
  required?: boolean;
  form?: string;
  placeholder?: string;
  "aria-describedby"?: string;
  "aria-invalid"?: boolean;
  "aria-label"?: string;
}) {
  const [inner, setInner] = useState(defaultValue ?? "");
  const value = controlled ?? inner;
  const [text, setText] = useState(formatDate(value));
  const [bad, setBad] = useState(false);
  const [open, setOpen] = useState(false);
  const [focus, setFocus] = useState(value || today());
  const wrap = useRef<HTMLDivElement>(null);
  const hidden = useRef<HTMLInputElement>(null);
  const grid = useRef<HTMLDivElement>(null);
  const btn = useRef<HTMLButtonElement>(null);

  const set = (v: string) => {
    if (controlled === undefined) setInner(v);
    onChange?.(v);
    setText(formatDate(v));
    setBad(false);
    requestAnimationFrame(() => announce(hidden.current));
  };
  const outOfRange = (v: string) => (min && v < min) || (max && v > max);

  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => !wrap.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener("pointerdown", away);
    return () => document.removeEventListener("pointerdown", away);
  }, [open]);
  useEffect(() => {
    if (open) grid.current?.querySelector<HTMLButtonElement>(`[data-d="${focus}"]`)?.focus();
  }, [open, focus]);

  const [fy, fm] = focus.split("-").map(Number);
  const cells = useMemo(() => {
    const first = new Date(Date.UTC(fy, fm - 1, 1));
    const lead = (first.getUTCDay() + 6) % 7;
    return Array.from({ length: 42 }, (_, i) => {
      const d = new Date(Date.UTC(fy, fm - 1, 1 - lead + i));
      return { v: iso(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()), day: d.getUTCDate(), out: d.getUTCMonth() !== fm - 1 };
    });
  }, [fy, fm]);
  const shift = (days: number, months = 0) => {
    const [y, m, d] = focus.split("-").map(Number);
    const t = new Date(Date.UTC(y, m - 1 + months, months ? Math.min(d, 28) : d + days));
    setFocus(iso(t.getUTCFullYear(), t.getUTCMonth(), t.getUTCDate()));
  };
  const pick = (v: string) => {
    if (outOfRange(v)) return;
    set(v);
    setOpen(false);
    btn.current?.focus();
  };
  const t = today();

  return (
    <div ref={wrap} className="a-date" data-open={open || undefined}>
      {name ? <input ref={hidden} type="hidden" name={name} value={value} form={form} /> : null}
      <input
        id={id}
        className="input"
        value={text}
        placeholder={placeholder}
        disabled={disabled}
        required={required}
        autoComplete="off"
        aria-label={ariaLabel}
        aria-describedby={describedBy}
        aria-invalid={invalid || bad || undefined}
        onChange={(e) => {
          setText(e.target.value);
          const v = parseDate(e.target.value);
          if (v && !outOfRange(v)) {
            if (controlled === undefined) setInner(v);
            onChange?.(v);
            setFocus(v);
            setBad(false);
            requestAnimationFrame(() => announce(hidden.current));
          } else if (!e.target.value.trim()) {
            if (controlled === undefined) setInner("");
            onChange?.("");
            requestAnimationFrame(() => announce(hidden.current));
          }
        }}
        onBlur={() => {
          if (!text.trim()) return set("");
          const v = parseDate(text);
          if (v && !outOfRange(v)) setText(formatDate(v));
          else setBad(true);
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown" && e.altKey) {
            e.preventDefault();
            setFocus(value || t);
            setOpen(true);
          }
        }}
      />
      <button
        ref={btn}
        type="button"
        className="a-date-btn"
        disabled={disabled}
        aria-label={value ? `Change date, ${formatDate(value)}` : "Choose date"}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => {
          setFocus(value || t);
          setOpen((o) => !o);
        }}
      >
        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" aria-hidden="true">
          <rect x="3.5" y="5" width="17" height="15.5" rx="2.5" />
          <path d="M3.5 10h17M8 3v4M16 3v4" />
        </svg>
      </button>
      {bad ? (
        <span className="a-err a-date-bad" role="status">
          Use a date like {formatDate(t)}.
        </span>
      ) : null}
      {open ? (
        <div className="a-pop a-cal" role="dialog" aria-label="Choose a date" onKeyDown={(e) => {
            if (e.key !== "Escape") return;
            e.stopPropagation();
            setOpen(false);
            btn.current?.focus();
          }}>
          <div className="a-cal-h">
            <button type="button" className="a-icon-btn" aria-label="Previous month" onClick={() => shift(0, -1)}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
                <path d="M15 6l-6 6 6 6" />
              </svg>
            </button>
            <strong aria-live="polite">
              {LONG[fm - 1]} {fy}
            </strong>
            <button type="button" className="a-icon-btn" aria-label="Next month" onClick={() => shift(0, 1)}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
                <path d="M9 6l6 6-6 6" />
              </svg>
            </button>
          </div>
          <div
            ref={grid}
            className="a-cal-g"
            role="grid"
            aria-label={`${LONG[fm - 1]} ${fy}`}
            onKeyDown={(e) => {
              const k: Record<string, () => void> = {
                ArrowLeft: () => shift(-1),
                ArrowRight: () => shift(1),
                ArrowUp: () => shift(-7),
                ArrowDown: () => shift(7),
                PageUp: () => shift(0, -1),
                PageDown: () => shift(0, 1),
              };
              if (k[e.key]) {
                e.preventDefault();
                k[e.key]();
              }
            }}
          >
            <div role="row" className="a-cal-w">
              {DAYS.map((d) => (
                <span key={d} role="columnheader" aria-label={d}>
                  {d}
                </span>
              ))}
            </div>
            {Array.from({ length: 6 }, (_, r) => (
              <div role="row" key={r}>
                {cells.slice(r * 7, r * 7 + 7).map((c) => (
                  <span role="gridcell" key={c.v} aria-selected={c.v === value || undefined}>
                    <button
                      type="button"
                      data-d={c.v}
                      tabIndex={c.v === focus ? 0 : -1}
                      disabled={!!outOfRange(c.v)}
                      data-out={c.out || undefined}
                      data-today={c.v === t || undefined}
                      data-on={c.v === value || undefined}
                      aria-label={formatDate(c.v)}
                      aria-current={c.v === t ? "date" : undefined}
                      onClick={() => pick(c.v)}
                    >
                      {c.day}
                    </button>
                  </span>
                ))}
              </div>
            ))}
          </div>
          <div className="a-cal-f">
            <button type="button" className="btn bs a-btn a-btn-sm" disabled={!!outOfRange(t)} onClick={() => pick(t)}>
              Today
            </button>
            {value && !required ? (
              <button type="button" className="btn a-btn a-btn-sm a-btn-ghost" onClick={() => {
                  set("");
                  setOpen(false);
                  btn.current?.focus();
                }}>
                Clear
              </button>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}
