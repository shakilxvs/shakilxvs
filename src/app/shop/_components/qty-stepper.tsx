"use client";

import { useState, type KeyboardEvent } from "react";
import s from "../shop.module.css";

/**
 * A − n + quantity control. The number is a spin button (arrow keys, Page Up/Down, Home/End,
 * typing) and takes the one tab stop, as in the ARIA spin button pattern; the − and + buttons
 * are for pointer and touch (screen readers still reach them). At a limit a button turns inert
 * (aria-disabled) instead of disabled, so it never drops focus.
 * `size="lg"` matches the 52px "Add to cart" button; the default fits a cart line (44px).
 */
export function QtyStepper({
  value,
  onChange,
  min = 1,
  max,
  label,
  labelledBy,
  less,
  more,
  size = "md",
  id,
}: {
  value: number;
  onChange: (qty: number) => void;
  min?: number;
  max: number;
  /** Accessible name of the group and the number (when there is no visible label). */
  label?: string;
  /** Id of a visible label, used instead of `label`. */
  labelledBy?: string;
  less: string;
  more: string;
  size?: "md" | "lg";
  id?: string;
}) {
  const top = Math.max(min, max);
  // What is typed, kept apart from the committed value until Enter or blur.
  const [draft, setDraft] = useState(String(value));
  // A new value from outside (the cart repriced, a size changed) replaces the draft.
  const [seen, setSeen] = useState(value);
  if (seen !== value) {
    setSeen(value);
    setDraft(String(value));
  }

  const clamp = (n: number) => Math.min(top, Math.max(min, Math.round(n)));
  const commit = (n: number) => {
    const next = Number.isFinite(n) ? clamp(n) : value;
    setDraft(String(next));
    if (next !== value) onChange(next);
  };
  const atMin = value <= min;
  const atMax = value >= top;

  function onKey(e: KeyboardEvent<HTMLInputElement>) {
    // Arrow keys step through onChange so the buttons, the number and the cart move together.
    const step: Record<string, number> = { ArrowUp: value + 1, ArrowDown: value - 1, PageUp: value + 5, PageDown: value - 5, Home: min, End: top };
    if (e.key in step) {
      e.preventDefault();
      commit(step[e.key]!);
    } else if (e.key === "Enter") {
      e.preventDefault();
      commit(Number(draft));
    }
  }

  const name = labelledBy ? { "aria-labelledby": labelledBy } : { "aria-label": label };
  return (
    <div className={s.stepper} data-size={size} role="group" {...name}>
      <button
        type="button"
        aria-label={less}
        aria-disabled={atMin || undefined}
        tabIndex={-1}
        onClick={() => !atMin && commit(value - 1)}
      >
        <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
          <path d="M3 8h10" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        </svg>
      </button>
      <input
        id={id}
        type="text"
        inputMode="numeric"
        pattern="[0-9]*"
        role="spinbutton"
        aria-valuemin={min}
        aria-valuemax={top}
        aria-valuenow={value}
        autoComplete="off"
        {...name}
        value={draft}
        onChange={(e) => setDraft(e.target.value.replace(/\D/g, "").slice(0, 3))}
        onBlur={() => commit(draft === "" ? value : Number(draft))}
        onKeyDown={onKey}
        onFocus={(e) => e.currentTarget.select()}
      />
      <button
        type="button"
        aria-label={more}
        aria-disabled={atMax || undefined}
        tabIndex={-1}
        onClick={() => !atMax && commit(value + 1)}
      >
        <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
          <path d="M3 8h10M8 3v10" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        </svg>
      </button>
    </div>
  );
}
