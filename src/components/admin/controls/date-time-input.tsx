"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { DateInput } from "./date-input";
import { announce } from "./select";

const pad = (n: number) => String(n).padStart(2, "0");

/** "14:30", "2:30 pm", "2pm", "1430", "9" → "HH:MM" (24-hour), or null. */
export function parseTime(text: string): string | null {
  const t = text.trim().toLowerCase().replace(/[\s.]/g, "");
  const m = t.match(/^(\d{1,2})(?::?(\d{2}))?(am|pm|a|p)?$/);
  if (!m) return null;
  let h = +m[1];
  const min = m[2] ? +m[2] : 0;
  if (min > 59) return null;
  if (m[3]) {
    if (h < 1 || h > 12) return null;
    h = (h % 12) + (m[3][0] === "p" ? 12 : 0);
  } else if (h > 23) return null;
  return `${pad(h)}:${pad(min)}`;
}

/** "14:30" → "2:30 pm". */
export function formatTime(v: string): string {
  const m = v.match(/^(\d{2}):(\d{2})$/);
  if (!m) return v;
  const h = +m[1];
  return `${h % 12 || 12}:${m[2]} ${h < 12 ? "am" : "pm"}`;
}

/** The time now in `timeZone`, rounded down to five minutes, as "HH:MM". */
function nowIn(timeZone: string): string {
  const [h, m] = new Intl.DateTimeFormat("en-GB", { timeZone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
    .format(new Date())
    .split(":")
    .map(Number);
  return `${pad(h)}:${pad(m - (m % 5))}`;
}

/** Every half hour of the day, for the list. Any minute can still be typed. */
const STEPS = Array.from({ length: 48 }, (_, i) => `${pad(Math.floor(i / 2))}:${i % 2 ? "30" : "00"}`);

/**
 * Time of day: type it in any common form ("2:30 pm", "14:30") or pick from the list. A combobox:
 * Down opens the list, Up/Down move, Enter picks, Escape closes.
 */
export function TimeInput({
  id,
  value,
  onChange,
  disabled,
  invalid,
  "aria-label": ariaLabel = "Time",
}: {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  invalid?: boolean;
  "aria-label"?: string;
}) {
  const auto = useId();
  const inputId = id ?? `${auto}-t`;
  const listId = `${auto}-list`;
  const [text, setText] = useState(value ? formatTime(value) : "");
  const [bad, setBad] = useState(false);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const wrap = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLUListElement>(null);
  /** The last value this field sent, so typing "2:30" is not rewritten to "2:30 am" mid-word. */
  const own = useRef<string | null>(null);

  // A value set from outside (the date field filling in the time) shows here.
  useEffect(() => {
    if (value === own.current) return;
    setText(value ? formatTime(value) : "");
    setBad(false);
  }, [value]);
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => !wrap.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener("pointerdown", away);
    return () => document.removeEventListener("pointerdown", away);
  }, [open]);
  useEffect(() => {
    if (open) list.current?.querySelector(`[data-i="${active}"]`)?.scrollIntoView({ block: "nearest" });
  }, [open, active]);

  /** The step at or just before `v` ("09:40" → "09:30"). */
  const nearest = (v: string) => Math.max(0, STEPS.findLastIndex((s) => s <= (v || "09:00")));
  const show = () => {
    setActive(nearest(value));
    setOpen(true);
  };
  const pick = (v: string) => {
    own.current = v;
    onChange(v);
    setText(formatTime(v));
    setBad(false);
    setOpen(false);
  };

  return (
    <div ref={wrap} className="a-time" data-open={open || undefined}>
      <input
        id={inputId}
        className="input"
        value={text}
        placeholder="Time"
        disabled={disabled}
        autoComplete="off"
        role="combobox"
        aria-label={ariaLabel}
        aria-autocomplete="none"
        aria-expanded={open}
        aria-controls={listId}
        aria-activedescendant={open ? `${listId}-${active}` : undefined}
        aria-invalid={invalid || bad || undefined}
        onChange={(e) => {
          setText(e.target.value);
          const v = parseTime(e.target.value);
          if (v) {
            own.current = v;
            onChange(v);
            setActive(nearest(v));
            setBad(false);
          }
        }}
        onBlur={() => {
          setOpen(false);
          const v = parseTime(text);
          if (v) setText(formatTime(v));
          else if (!text.trim() && value) setText(formatTime(value));
          else setBad(!!text.trim());
        }}
        onKeyDown={(e) => {
          const keys: Record<string, () => void> = {
            ArrowDown: () => (open ? setActive((a) => Math.min(STEPS.length - 1, a + 1)) : show()),
            ArrowUp: () => open && setActive((a) => Math.max(0, a - 1)),
            Enter: () => open && pick(STEPS[active]),
            Escape: () => open && setOpen(false),
          };
          if (keys[e.key] && (open || e.key === "ArrowDown")) {
            e.preventDefault();
            e.stopPropagation();
            keys[e.key]();
          }
        }}
      />
      <button
        type="button"
        className="a-date-btn"
        tabIndex={-1}
        disabled={disabled}
        aria-label={value ? `Change time, ${formatTime(value)}` : "Choose time"}
        onClick={() => (open ? setOpen(false) : show())}
      >
        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" aria-hidden="true">
          <circle cx="12" cy="12" r="8.5" />
          <path d="M12 7.5V12l3 2" />
        </svg>
      </button>
      {bad ? (
        <span className="a-err a-date-bad" role="status">
          Use a time like 2:30 pm.
        </span>
      ) : null}
      {open ? (
        <div className="a-pop a-select-pop a-time-pop">
          <ul ref={list} id={listId} role="listbox" aria-label={ariaLabel}>
            {STEPS.map((s, i) => (
              <li
                key={s}
                id={`${listId}-${i}`}
                data-i={i}
                role="option"
                aria-selected={s === value}
                data-active={i === active || undefined}
                onPointerMove={() => setActive(i)}
                onPointerDown={(e) => e.preventDefault()}
                onClick={() => pick(s)}
              >
                {formatTime(s)}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}

const split = (v: string): [string, string] => {
  const m = v.match(/^(\d{4}-\d{2}-\d{2})(?:T(\d{2}:\d{2}))?/);
  return m ? [m[1], m[2] ?? ""] : ["", ""];
};

/**
 * Date and time of day: the calendar date field beside a time field. Submits "YYYY-MM-DDTHH:MM" under
 * `name`, what `<input type=datetime-local>` sent, or "" when there is no date. Picking a date with no
 * time fills in the time now (in `timeZone`), so a date never goes out at a silent midnight.
 */
export function DateTimeInput({
  id,
  name,
  defaultValue,
  value: controlled,
  onChange,
  min,
  max,
  disabled,
  form,
  timeZone = "Asia/Dhaka",
  "aria-describedby": describedBy,
  "aria-invalid": invalid,
}: {
  id?: string;
  name?: string;
  defaultValue?: string | null;
  value?: string;
  onChange?: (value: string) => void;
  /** "YYYY-MM-DDTHH:MM"; only the date part limits the calendar (the server checks the time). */
  min?: string;
  max?: string;
  disabled?: boolean;
  form?: string;
  timeZone?: string;
  "aria-describedby"?: string;
  "aria-invalid"?: boolean;
}) {
  const [inner, setInner] = useState(defaultValue ?? "");
  const value = controlled ?? inner;
  const [date, time] = useMemo(() => split(value), [value]);
  const hidden = useRef<HTMLInputElement>(null);

  const set = (d: string, t: string) => {
    const v = d ? `${d}T${t || nowIn(timeZone)}` : "";
    if (controlled === undefined) setInner(v);
    onChange?.(v);
    requestAnimationFrame(() => announce(hidden.current));
  };

  return (
    <div className="a-dt" role="group" aria-describedby={describedBy}>
      {name ? <input ref={hidden} type="hidden" name={name} value={value} form={form} /> : null}
      <DateInput
        id={id}
        value={date}
        onChange={(d) => set(d, time)}
        min={min?.slice(0, 10)}
        max={max?.slice(0, 10)}
        disabled={disabled}
        aria-invalid={invalid}
        aria-describedby={describedBy}
      />
      <TimeInput value={time} onChange={(t) => set(date || "", t)} disabled={disabled || !date} invalid={invalid} />
    </div>
  );
}
