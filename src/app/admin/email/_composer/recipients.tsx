"use client";

import { useId, useMemo, useRef, useState } from "react";
import { useFieldError } from "@/components/admin/form/editor-form";

export type Contact = { name: string; email: string; sub: string };

const EMAIL = /^[^\s@<>(),;:"[\]]+@[^\s@<>(),;:"[\]]+\.[^\s@<>(),;:"[\]]{2,}$/;
const isEmail = (v: string) => EMAIL.test(v) && v.length <= 254;

/** "Ana <ana@x.com>" → ana@x.com; anything else trimmed. */
const bare = (v: string) => (v.match(/<([^>]+)>/)?.[1] ?? v).trim().replace(/^mailto:/i, "");

/**
 * One address row of the composer (To, Cc or Bcc): typed addresses become chips, and matching
 * contacts are suggested while typing. The chips go to the server as a JSON array in `name`.
 */
export function RecipientField({
  name,
  label,
  contacts,
  value,
  onChange,
  autoFocus,
  action,
}: {
  name: string;
  label: string;
  contacts: Contact[];
  value: string[];
  onChange: (next: string[]) => void;
  autoFocus?: boolean;
  action?: React.ReactNode;
}) {
  const id = useId();
  const listId = `${id}-list`;
  const error = useFieldError(name);
  const input = useRef<HTMLInputElement>(null);
  const [text, setText] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);

  const byEmail = useMemo(() => new Map(contacts.map((c) => [c.email.toLowerCase(), c])), [contacts]);
  const matches = useMemo(() => {
    const q = text.trim().toLowerCase();
    if (!q) return [];
    const taken = new Set(value.map((v) => v.toLowerCase()));
    return contacts
      .filter((c) => !taken.has(c.email.toLowerCase()) && (c.name.toLowerCase().includes(q) || c.email.toLowerCase().includes(q) || c.sub.toLowerCase().includes(q)))
      .slice(0, 8);
  }, [text, contacts, value]);

  const add = (raw: string[]) => {
    const seen = new Set(value.map((v) => v.toLowerCase()));
    const next = [...value];
    for (const r of raw) {
      const v = bare(r);
      if (!v || seen.has(v.toLowerCase())) continue;
      seen.add(v.toLowerCase());
      next.push(v);
    }
    if (next.length !== value.length) onChange(next);
    setText("");
    setActive(0);
  };

  const commit = () => {
    const parts = text.split(/[,;\s]+/).filter(Boolean);
    if (parts.length) add(parts);
  };

  const showList = open && matches.length > 0;

  return (
    <div className="ec-row" data-invalid={error ? "" : undefined}>
      <label className="ec-label" htmlFor={id}>
        {label}
      </label>
      <div className="ec-chips" onClick={() => input.current?.focus()}>
        {value.map((v) => {
          const c = byEmail.get(v.toLowerCase());
          const ok = isEmail(v);
          return (
            <span key={v} className="ec-chip" data-bad={ok ? undefined : ""} title={ok ? v : "This doesn't look like an email address"}>
              {c ? (
                <>
                  <span>{c.name}</span>
                  <span className="ec-chip-sub">{v}</span>
                </>
              ) : (
                <span>{v}</span>
              )}
              <button type="button" aria-label={`Remove ${v}`} onClick={() => onChange(value.filter((x) => x !== v))}>
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true">
                  <path d="M6 6l12 12M18 6L6 18" />
                </svg>
              </button>
            </span>
          );
        })}
        <div className="ec-combo">
          <input
            ref={input}
            id={id}
            className="ec-bare"
            type="text"
            inputMode="email"
            autoComplete="off"
            spellCheck={false}
            autoFocus={autoFocus}
            role="combobox"
            aria-expanded={showList}
            aria-controls={listId}
            aria-autocomplete="list"
            aria-activedescendant={showList ? `${listId}-${active}` : undefined}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? `${id}-err` : undefined}
            placeholder={value.length ? "" : "Name or email address"}
            value={text}
            onChange={(e) => {
              const v = e.target.value;
              if (/[,;]/.test(v)) {
                add(v.split(/[,;]+/).filter(Boolean));
                return;
              }
              setText(v);
              setOpen(true);
              setActive(0);
            }}
            onFocus={() => setOpen(true)}
            onBlur={() => {
              // Let a click on a suggestion land first.
              setTimeout(() => {
                setOpen(false);
                commit();
              }, 120);
            }}
            onPaste={(e) => {
              const t = e.clipboardData.getData("text");
              if (/[,;\n]/.test(t)) {
                e.preventDefault();
                add(t.split(/[,;\n]+/).filter(Boolean));
              }
            }}
            onKeyDown={(e) => {
              if (showList && e.key === "ArrowDown") {
                e.preventDefault();
                setActive((a) => (a + 1) % matches.length);
              } else if (showList && e.key === "ArrowUp") {
                e.preventDefault();
                setActive((a) => (a - 1 + matches.length) % matches.length);
              } else if (e.key === "Enter" || e.key === "Tab") {
                if (showList && matches[active]) {
                  e.preventDefault();
                  add([matches[active]!.email]);
                } else if (text.trim()) {
                  if (e.key === "Enter") e.preventDefault();
                  commit();
                }
              } else if (e.key === " " && isEmail(text.trim())) {
                e.preventDefault();
                commit();
              } else if (e.key === "Backspace" && !text && value.length) {
                onChange(value.slice(0, -1));
              } else if (e.key === "Escape") {
                setOpen(false);
              }
            }}
          />
          {showList ? (
            <ul id={listId} className="ec-list" role="listbox" aria-label={`${label} suggestions`}>
              {matches.map((c, i) => (
                <li
                  key={c.email}
                  id={`${listId}-${i}`}
                  role="option"
                  aria-selected={i === active}
                  className="ec-opt"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    add([c.email]);
                  }}
                  onMouseEnter={() => setActive(i)}
                >
                  <strong>{c.name}</strong>
                  <span>
                    {c.email}
                    {c.sub ? ` · ${c.sub}` : ""}
                  </span>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      </div>
      {action ? <div className="ec-row-act">{action}</div> : null}
      <input type="hidden" name={name} value={JSON.stringify(value)} />
      {error ? (
        <p id={`${id}-err`} className="a-err ec-row-err">
          {error}
        </p>
      ) : null}
    </div>
  );
}
