"use client";

import { useId, useRef, useState } from "react";
import { slugify } from "@/lib/markdown";
import { CharCount, useAutoGrow } from "../controls/char-count";
import { ColorInput } from "../controls/color-input";
import { DateInput } from "../controls/date-input";
import { NumberInput } from "../controls/number-input";
import { Select } from "../controls/select";
import { TagInput } from "../controls/tag-input";
import { Toggle } from "../controls/toggle";
import { useFieldError } from "./editor-form";

type Base = { name: string; label: string; hint?: string; required?: boolean };

function Shell({ id, label, hint, error, children, required }: { id: string; label: string; hint?: string; error?: string; children: React.ReactNode; required?: boolean }) {
  return (
    <div className="field">
      <label id={`${id}-label`} htmlFor={id}>
        {label}
        {required ? <span aria-hidden="true"> *</span> : null}
      </label>
      {hint ? (
        <span id={`${id}-hint`} className="a-hint">
          {hint}
        </span>
      ) : null}
      {children}
      {error ? (
        <p id={`${id}-err`} className="a-err">
          {error}
        </p>
      ) : null}
    </div>
  );
}

function describedBy(id: string, hint?: string, error?: string) {
  return [hint ? `${id}-hint` : "", error ? `${id}-err` : ""].filter(Boolean).join(" ") || undefined;
}

export function TextField({
  name,
  label,
  hint,
  required,
  defaultValue,
  type = "text",
  maxLength = 200,
  placeholder,
  min,
  max,
  step,
  prefix,
  suffix,
}: Base & {
  defaultValue?: string | number | null;
  type?: "text" | "email" | "url" | "date" | "number";
  maxLength?: number;
  placeholder?: string;
  /** Number and date limits. */
  min?: number | string;
  max?: number | string;
  step?: number;
  /** Units shown inside a number field (e.g. "৳", "min"). */
  prefix?: string;
  suffix?: string;
}) {
  const id = useId();
  const error = useFieldError(name);
  const aria = { "aria-invalid": error ? true : undefined, "aria-describedby": describedBy(id, hint, error) };
  return (
    <Shell id={id} label={label} hint={hint} error={error} required={required}>
      {type === "number" ? (
        <NumberInput
          id={id}
          name={name}
          defaultValue={defaultValue}
          min={typeof min === "number" ? min : undefined}
          max={typeof max === "number" ? max : undefined}
          step={step}
          prefix={prefix}
          suffix={suffix}
          placeholder={placeholder}
          required={required}
          {...aria}
        />
      ) : type === "date" ? (
        <DateInput
          id={id}
          name={name}
          defaultValue={defaultValue == null ? "" : String(defaultValue)}
          min={typeof min === "string" ? min : undefined}
          max={typeof max === "string" ? max : undefined}
          required={required}
          {...aria}
        />
      ) : (
        <input
          id={id}
          className="input"
          name={name}
          type={type}
          defaultValue={defaultValue ?? ""}
          maxLength={maxLength}
          placeholder={placeholder}
          aria-required={required || undefined}
          {...aria}
        />
      )}
    </Shell>
  );
}

/** A text box that grows as you type, with a character count against `maxLength`. */
export function TextArea({
  name,
  label,
  hint,
  required,
  defaultValue,
  rows = 3,
  maxLength = 2000,
  count = true,
}: Base & { defaultValue?: string | null; rows?: number; maxLength?: number; count?: boolean }) {
  const id = useId();
  const error = useFieldError(name);
  const ref = useRef<HTMLTextAreaElement>(null);
  const [length, setLength] = useState((defaultValue ?? "").length);
  useAutoGrow(ref);
  return (
    <Shell id={id} label={label} hint={hint} error={error} required={required}>
      <textarea
        ref={ref}
        id={id}
        className="input"
        name={name}
        rows={rows}
        style={{ "--rows": rows } as React.CSSProperties}
        defaultValue={defaultValue ?? ""}
        maxLength={maxLength}
        onInput={(e) => setLength(e.currentTarget.value.length)}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(id, hint, error)}
        aria-required={required || undefined}
      />
      {count ? <CharCount length={length} max={maxLength} /> : null}
    </Shell>
  );
}

/** One item per line (stored as a list). */
export function LinesField({ defaultValue, ...rest }: Base & { defaultValue?: readonly string[] | null; rows?: number }) {
  return <TextArea {...rest} defaultValue={(defaultValue ?? []).join("\n")} hint={rest.hint ?? "One per line."} maxLength={12000} count={false} />;
}

/** The site's own colours, offered as one-click swatches beside any colour field. */
export const PALETTE = [
  { value: "#4f3fd8", label: "Brand violet" },
  { value: "#9d90f2", label: "Lilac" },
  { value: "#17133d", label: "Ink" },
  { value: "#55507a", label: "Slate" },
  { value: "#1f7a4d", label: "Green" },
  { value: "#8a5200", label: "Amber" },
  { value: "#b3261e", label: "Red" },
] as const;

/** Hex colour with a swatch, the system picker and the palette. Empty allowed unless required. */
export function ColorField({ name, label, hint, required, defaultValue, placeholder }: Base & { defaultValue?: string | null; placeholder?: string }) {
  const id = useId();
  const error = useFieldError(name);
  return (
    <Shell id={id} label={label} hint={hint} error={error} required={required}>
      <ColorInput
        id={id}
        name={name}
        defaultValue={defaultValue ?? ""}
        allowEmpty={!required}
        placeholder={placeholder}
        presets={PALETTE}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(id, hint, error)}
      />
    </Shell>
  );
}

/** Tags as chips; submits them comma-separated, as before. */
export function TagsField({ name, label, hint, required, defaultValue, suggestions }: Base & { defaultValue?: readonly string[] | null; suggestions?: readonly string[] }) {
  const id = useId();
  const error = useFieldError(name);
  const h = hint ?? "Press Enter or a comma after each one.";
  return (
    <Shell id={id} label={label} hint={h} error={error} required={required}>
      <TagInput id={id} name={name} defaultValue={defaultValue} suggestions={suggestions} aria-invalid={error ? true : undefined} aria-describedby={describedBy(id, h, error)} />
    </Shell>
  );
}

export function SelectField({
  name,
  label,
  hint,
  required,
  defaultValue,
  options,
  searchable,
}: Base & { defaultValue?: string | null; options: readonly { value: string; label: string; hint?: string }[]; searchable?: boolean }) {
  const id = useId();
  const error = useFieldError(name);
  return (
    <Shell id={id} label={label} hint={hint} error={error} required={required}>
      <Select
        id={id}
        name={name}
        options={options}
        defaultValue={defaultValue ?? options[0]?.value}
        searchable={searchable}
        required={required}
        aria-labelledby={searchable || options.length > 10 ? `${id}-label ${id}` : undefined}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(id, hint, error)}
      />
    </Shell>
  );
}

/** On/off setting, drawn as a switch (still a checkbox to the form: submits "on"). */
export function CheckboxField({ name, label, hint, defaultChecked }: Base & { defaultChecked?: boolean }) {
  const id = useId();
  const error = useFieldError(name);
  return (
    <div className="a-toggle-field">
      <Toggle id={id} name={name} label={label} hint={hint} defaultChecked={defaultChecked} aria-describedby={error ? `${id}-err` : undefined} />
      {error ? (
        <p id={`${id}-err`} className="a-err">
          {error}
        </p>
      ) : null}
    </div>
  );
}

/**
 * URL slug. Left empty, the server makes one from the title. "From title" fills it from the
 * field named `from` in the same form.
 */
export function SlugField({ name = "slug", label = "Slug", from = "title", prefix, defaultValue }: { name?: string; label?: string; from?: string; prefix: string; defaultValue?: string | null }) {
  const id = useId();
  const error = useFieldError(name);
  const [value, setValue] = useState(defaultValue ?? "");
  const input = useRef<HTMLInputElement>(null);
  return (
    <Shell id={id} label={label} error={error}>
      <div className="a-slug">
        {/* The path sits inside the field, before the slug, so the whole address reads as one. */}
        <div className="input a-affix" onClick={() => input.current?.focus()}>
          <span id={`${id}-pre`} className="a-affix-pre">
            {prefix}
          </span>
          <input
            ref={input}
            id={id}
            name={name}
            value={value}
            onChange={(e) => setValue(e.target.value)}
            placeholder="made-from-the-title"
            maxLength={80}
            aria-invalid={error ? true : undefined}
            aria-describedby={[`${id}-pre`, error ? `${id}-err` : ""].filter(Boolean).join(" ")}
          />
        </div>
        <button
          type="button"
          className="btn bs a-btn a-btn-sm"
          onClick={(e) => {
            const src = e.currentTarget.form?.elements.namedItem(from);
            if (src && "value" in src) setValue(slugify(String(src.value)));
          }}
        >
          From title
        </button>
      </div>
    </Shell>
  );
}
