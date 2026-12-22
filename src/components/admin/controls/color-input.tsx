"use client";

import { useRef, useState } from "react";
import { announce } from "./select";

const HEX = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;
const full = (h: string) => (h.length === 4 ? `#${h[1]}${h[1]}${h[2]}${h[2]}${h[3]}${h[3]}` : h).toLowerCase();

/**
 * Colour: a swatch that opens the system picker, a hex box, and optional preset swatches (e.g. the
 * theme palette). Submits "#rrggbb" (or "" when empty and allowed) under `name`.
 */
export function ColorInput({
  id,
  name,
  defaultValue,
  value: controlled,
  onChange,
  presets = [],
  allowEmpty,
  placeholder = "#5b4bd5",
  "aria-describedby": describedBy,
  "aria-invalid": invalid,
  "aria-label": ariaLabel,
}: {
  id?: string;
  name?: string;
  defaultValue?: string | null;
  value?: string;
  onChange?: (value: string) => void;
  presets?: readonly { value: string; label: string }[];
  allowEmpty?: boolean;
  placeholder?: string;
  "aria-describedby"?: string;
  "aria-invalid"?: boolean;
  "aria-label"?: string;
}) {
  const [inner, setInner] = useState(defaultValue ?? "");
  const value = controlled ?? inner;
  const [text, setText] = useState(value);
  const hidden = useRef<HTMLInputElement>(null);
  const set = (v: string) => {
    if (controlled === undefined) setInner(v);
    setText(v);
    onChange?.(v);
    requestAnimationFrame(() => announce(hidden.current));
  };
  const ok = HEX.test(text) || (allowEmpty && !text);
  return (
    <div className="a-color">
      {name ? <input ref={hidden} type="hidden" name={name} value={HEX.test(value) ? full(value) : allowEmpty ? "" : value} /> : null}
      <span className="a-color-sw" style={{ background: HEX.test(value) ? value : undefined }} data-empty={!HEX.test(value) || undefined}>
        <input
          type="color"
          tabIndex={-1}
          aria-hidden="true"
          value={HEX.test(value) ? full(value) : "#000000"}
          onChange={(e) => set(e.target.value)}
        />
      </span>
      <input
        id={id}
        className="input"
        value={text}
        placeholder={placeholder}
        spellCheck={false}
        autoComplete="off"
        maxLength={7}
        aria-label={ariaLabel}
        aria-describedby={describedBy}
        aria-invalid={invalid || !ok || undefined}
        onChange={(e) => {
          const v = e.target.value.trim();
          const withHash = v && !v.startsWith("#") ? `#${v}` : v;
          setText(withHash);
          if (HEX.test(withHash) || (allowEmpty && !withHash)) {
            if (controlled === undefined) setInner(withHash);
            onChange?.(withHash);
            requestAnimationFrame(() => announce(hidden.current));
          }
        }}
        onBlur={() => HEX.test(text) && setText(full(text))}
      />
      {presets.length ? (
        <span className="a-color-presets" role="group" aria-label="Preset colours">
          {presets.map((p) => (
            <button
              key={p.value}
              type="button"
              className="a-color-p"
              style={{ background: p.value }}
              aria-label={p.label}
              aria-pressed={full(p.value) === full(value || "#")}
              title={p.label}
              onClick={() => set(full(p.value))}
            />
          ))}
        </span>
      ) : null}
    </div>
  );
}
