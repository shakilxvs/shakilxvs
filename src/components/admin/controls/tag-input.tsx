"use client";

import { useRef, useState } from "react";
import { announce } from "./select";

/**
 * Tags as chips. Enter or comma adds, Backspace on an empty box removes the last one, pasting
 * "a, b, c" adds three. Submits the comma-separated list under `name` (what the old text field sent).
 */
export function TagInput({
  id,
  name,
  defaultValue,
  max = 30,
  maxLength = 60,
  suggestions = [],
  placeholder = "Add a tag",
  "aria-describedby": describedBy,
  "aria-invalid": invalid,
}: {
  id?: string;
  name: string;
  defaultValue?: readonly string[] | string | null;
  max?: number;
  maxLength?: number;
  suggestions?: readonly string[];
  placeholder?: string;
  "aria-describedby"?: string;
  "aria-invalid"?: boolean;
}) {
  const initial = Array.isArray(defaultValue) ? [...defaultValue] : String(defaultValue ?? "").split(",");
  const [tags, setTags] = useState<string[]>(initial.map((t) => t.trim()).filter(Boolean));
  const [text, setText] = useState("");
  const [note, setNote] = useState("");
  const hidden = useRef<HTMLInputElement>(null);
  const box = useRef<HTMLInputElement>(null);

  const update = (next: string[]) => {
    setTags(next);
    requestAnimationFrame(() => announce(hidden.current));
  };
  const add = (raw: string) => {
    const incoming = raw
      .split(",")
      .map((t) => t.trim().slice(0, maxLength))
      .filter(Boolean);
    if (!incoming.length) return;
    const next = [...tags];
    for (const t of incoming) {
      if (next.length >= max) break;
      if (!next.some((x) => x.toLowerCase() === t.toLowerCase())) next.push(t);
    }
    update(next);
    setNote(next.length > tags.length ? `Added ${next.slice(tags.length).join(", ")}.` : "Already added.");
    setText("");
  };
  const remove = (i: number) => {
    setNote(`Removed ${tags[i]}.`);
    update(tags.filter((_, j) => j !== i));
    box.current?.focus();
  };
  const listId = id ? `${id}-sugg` : undefined;
  const open = suggestions.filter((s) => !tags.some((t) => t.toLowerCase() === s.toLowerCase()) && s.toLowerCase().includes(text.trim().toLowerCase()));

  return (
    <div className="a-tags input" onClick={() => box.current?.focus()} data-invalid={invalid || undefined}>
      <input ref={hidden} type="hidden" name={name} value={tags.join(", ")} />
      {tags.map((t, i) => (
        <span key={t} className="a-tag">
          {t}
          <button type="button" aria-label={`Remove ${t}`} onClick={() => remove(i)}>
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" aria-hidden="true">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </span>
      ))}
      <input
        ref={box}
        id={id}
        value={text}
        list={suggestions.length ? listId : undefined}
        placeholder={tags.length ? "" : placeholder}
        maxLength={maxLength * 4}
        aria-describedby={describedBy}
        aria-invalid={invalid || undefined}
        disabled={tags.length >= max}
        onChange={(e) => {
          const v = e.target.value;
          if (v.includes(",")) add(v);
          else setText(v);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            add(text);
          } else if (e.key === "Backspace" && !text && tags.length) remove(tags.length - 1);
        }}
        onBlur={() => text.trim() && add(text)}
      />
      {suggestions.length ? (
        <datalist id={listId}>
          {open.map((s) => (
            <option key={s} value={s} />
          ))}
        </datalist>
      ) : null}
      <span className="sr-only" aria-live="polite">
        {note}
      </span>
    </div>
  );
}
