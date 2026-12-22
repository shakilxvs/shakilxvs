"use client";

import { useId, useState } from "react";
import { useFieldError } from "./editor-form";

/**
 * Pick several items from a list (related services, related projects). Sent as one
 * comma-separated value, in the order they were ticked. A saved value that is no longer in
 * `options` is kept and shown, so nothing is dropped silently.
 */
export function ChoiceListField({
  name,
  label,
  hint,
  defaultValue,
  options,
}: {
  name: string;
  label: string;
  hint?: string;
  defaultValue?: readonly string[] | null;
  options: readonly { value: string; label: string }[];
}) {
  const id = useId();
  const error = useFieldError(name);
  const [picked, setPicked] = useState<string[]>(defaultValue ? [...defaultValue] : []);
  const all = [...options, ...picked.filter((v) => !options.some((o) => o.value === v)).map((v) => ({ value: v, label: `${v} (not found)` }))];
  return (
    <fieldset className="field" style={{ border: 0, padding: 0, margin: 0 }} aria-describedby={hint ? `${id}-hint` : undefined}>
      <legend style={{ padding: 0, marginBottom: 8 }}>{label}</legend>
      {hint ? (
        <span id={`${id}-hint`} className="a-hint">
          {hint}
        </span>
      ) : null}
      <input type="hidden" name={name} value={picked.join(",")} />
      <div className="a-pairs" style={{ maxHeight: 260, overflowY: "auto" }}>
        {all.length ? (
          all.map((o) => (
            <label key={o.value} className="a-check">
              <input
                type="checkbox"
                checked={picked.includes(o.value)}
                onChange={(e) => setPicked((list) => (e.target.checked ? [...list, o.value] : list.filter((v) => v !== o.value)))}
              />
              <span>{o.label}</span>
            </label>
          ))
        ) : (
          <span className="a-hint">Nothing to pick yet.</span>
        )}
      </div>
      {error ? <p className="a-err">{error}</p> : null}
    </fieldset>
  );
}
