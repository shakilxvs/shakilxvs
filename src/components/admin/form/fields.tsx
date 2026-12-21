"use client";

import { useId, useState } from "react";
import { slugify } from "@/lib/markdown";
import { useFieldError } from "./editor-form";

type Base = { name: string; label: string; hint?: string; required?: boolean };

function Shell({ id, label, hint, error, children, required }: { id: string; label: string; hint?: string; error?: string; children: React.ReactNode; required?: boolean }) {
  return (
    <div className="field">
      <label htmlFor={id}>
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
}: Base & { defaultValue?: string | number | null; type?: "text" | "email" | "url" | "date" | "number"; maxLength?: number; placeholder?: string }) {
  const id = useId();
  const error = useFieldError(name);
  return (
    <Shell id={id} label={label} hint={hint} error={error} required={required}>
      <input
        id={id}
        className="input"
        name={name}
        type={type}
        defaultValue={defaultValue ?? ""}
        maxLength={type === "number" || type === "date" ? undefined : maxLength}
        placeholder={placeholder}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(id, hint, error)}
        aria-required={required || undefined}
      />
    </Shell>
  );
}

export function TextArea({
  name,
  label,
  hint,
  required,
  defaultValue,
  rows = 4,
  maxLength = 2000,
}: Base & { defaultValue?: string | null; rows?: number; maxLength?: number }) {
  const id = useId();
  const error = useFieldError(name);
  return (
    <Shell id={id} label={label} hint={hint} error={error} required={required}>
      <textarea
        id={id}
        className="input"
        name={name}
        rows={rows}
        defaultValue={defaultValue ?? ""}
        maxLength={maxLength}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(id, hint, error)}
        aria-required={required || undefined}
      />
    </Shell>
  );
}

/** One item per line (stored as a list). */
export function LinesField({ defaultValue, ...rest }: Base & { defaultValue?: readonly string[] | null; rows?: number }) {
  return <TextArea {...rest} defaultValue={(defaultValue ?? []).join("\n")} hint={rest.hint ?? "One per line."} maxLength={12000} />;
}

/** Comma-separated tags. */
export function TagsField({ defaultValue, ...rest }: Base & { defaultValue?: readonly string[] | null }) {
  return <TextField {...rest} defaultValue={(defaultValue ?? []).join(", ")} hint={rest.hint ?? "Separate with commas."} maxLength={1200} />;
}

export function SelectField({
  name,
  label,
  hint,
  required,
  defaultValue,
  options,
}: Base & { defaultValue?: string | null; options: readonly { value: string; label: string }[] }) {
  const id = useId();
  const error = useFieldError(name);
  return (
    <Shell id={id} label={label} hint={hint} error={error} required={required}>
      <select
        id={id}
        className="input"
        name={name}
        defaultValue={defaultValue ?? options[0]?.value}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(id, hint, error)}
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </Shell>
  );
}

export function CheckboxField({ name, label, hint, defaultChecked }: Base & { defaultChecked?: boolean }) {
  const id = useId();
  const error = useFieldError(name);
  return (
    <div>
      <label className="a-check" htmlFor={id}>
        <input id={id} type="checkbox" name={name} defaultChecked={defaultChecked} aria-describedby={describedBy(id, hint, error)} />
        <span>
          {label}
          {hint ? (
            <span id={`${id}-hint`} className="a-hint" style={{ display: "block" }}>
              {hint}
            </span>
          ) : null}
        </span>
      </label>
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
  return (
    <Shell id={id} label={label} hint={`${prefix}${value || "…"}`} error={error}>
      <div style={{ display: "flex", gap: 8 }}>
        <input
          id={id}
          className="input"
          name={name}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder="Made from the title if empty"
          maxLength={80}
          style={{ flex: 1, minWidth: 0 }}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy(id, prefix, error)}
        />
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
