"use client";

import { useId } from "react";

/**
 * On/off switch. A real checkbox with `role="switch"`, so it submits "on" under `name` exactly like
 * the checkbox it replaces, and works with labels, forms and keyboard as-is.
 */
export function Toggle({
  id: idProp,
  name,
  label,
  hint,
  defaultChecked,
  checked,
  onChange,
  disabled,
  form,
  value,
  "aria-describedby": describedBy,
}: {
  id?: string;
  name?: string;
  label: React.ReactNode;
  hint?: React.ReactNode;
  defaultChecked?: boolean;
  checked?: boolean;
  onChange?: (checked: boolean) => void;
  disabled?: boolean;
  form?: string;
  value?: string;
  "aria-describedby"?: string;
}) {
  const auto = useId();
  const id = idProp ?? auto;
  return (
    <label className="a-toggle" htmlFor={id} data-disabled={disabled || undefined}>
      <span className="a-toggle-t">
        <span id={`${id}-l`} className="a-toggle-l">
          {label}
        </span>
        {hint ? (
          <span id={`${id}-hint`} className="a-hint">
            {hint}
          </span>
        ) : null}
      </span>
      <input
        id={id}
        type="checkbox"
        role="switch"
        name={name}
        value={value}
        form={form}
        disabled={disabled}
        {...(checked !== undefined ? { checked } : { defaultChecked })}
        onChange={onChange ? (e) => onChange(e.target.checked) : undefined}
        aria-labelledby={`${id}-l`}
        aria-describedby={[hint ? `${id}-hint` : "", describedBy ?? ""].filter(Boolean).join(" ") || undefined}
      />
    </label>
  );
}
