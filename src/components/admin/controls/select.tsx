"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";

export type SelectOption = { value: string; label: string; hint?: string; disabled?: boolean };

/** Fires bubbling input/change events from a hidden input, so form-level listeners see the change. */
export function announce(el: HTMLInputElement | null) {
  if (!el) return;
  el.dispatchEvent(new Event("input", { bubbles: true }));
  el.dispatchEvent(new Event("change", { bubbles: true }));
}

type SelectProps = {
  id?: string;
  name?: string;
  options: readonly SelectOption[];
  defaultValue?: string | null;
  value?: string;
  onChange?: (value: string) => void;
  placeholder?: string;
  disabled?: boolean;
  required?: boolean;
  form?: string;
  searchable?: boolean;
  className?: string;
  "aria-label"?: string;
  "aria-labelledby"?: string;
  "aria-describedby"?: string;
  "aria-invalid"?: boolean;
};

/**
 * The one select for the console. Short lists (10 or fewer, not `searchable`) are a styled native
 * select: the best picker on phones, and the same closed look as everything else. Longer lists
 * become the filterable `Combobox`. Both submit under `name`.
 */
export function Select(props: SelectProps) {
  const { options, searchable } = props;
  if (searchable || options.length > 10) return <Combobox {...props} />;
  return <NativeSelect {...props} />;
}

function NativeSelect({
  id,
  name,
  options,
  defaultValue,
  value,
  onChange,
  placeholder,
  disabled,
  required,
  form,
  className,
  "aria-label": ariaLabel,
  "aria-labelledby": ariaLabelledby,
  "aria-describedby": ariaDescribedby,
  "aria-invalid": ariaInvalid,
}: SelectProps) {
  const hasEmpty = options.some((o) => o.value === "");
  return (
    <div className={`a-select a-select-native${className ? ` ${className}` : ""}`}>
      <select
        id={id}
        name={name}
        className="input"
        form={form}
        disabled={disabled}
        required={required}
        {...(value !== undefined ? { value } : { defaultValue: defaultValue ?? (placeholder && !hasEmpty ? "" : options[0]?.value) })}
        onChange={onChange ? (e) => onChange(e.target.value) : undefined}
        aria-label={ariaLabel}
        aria-labelledby={ariaLabelledby}
        aria-describedby={ariaDescribedby}
        aria-invalid={ariaInvalid || undefined}
      >
        {placeholder && !hasEmpty ? (
          <option value="" disabled>
            {placeholder}
          </option>
        ) : null}
        {options.map((o) => (
          <option key={o.value} value={o.value} disabled={o.disabled}>
            {o.hint ? `${o.label} (${o.hint})` : o.label}
          </option>
        ))}
      </select>
      <svg className="a-select-chev" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
        <path d="M7 10l5 5 5-5" />
      </svg>
    </div>
  );
}

/**
 * Combobox for long lists. A button shows the choice; a listbox opens below (or above, near the bottom of
 * the window). More than 8 options adds a filter box. Submits through a hidden input named `name`,
 * so it drops into any form that used a native select. Keyboard: arrows, Home/End, typing to jump,
 * Enter/Space to pick, Escape to close.
 */
export function Combobox({
  id: idProp,
  name,
  options,
  defaultValue,
  value: controlled,
  onChange,
  placeholder = "Choose…",
  disabled,
  required,
  form,
  searchable,
  className,
  "aria-label": ariaLabel,
  "aria-labelledby": ariaLabelledby,
  "aria-describedby": ariaDescribedby,
  "aria-invalid": ariaInvalid,
}: SelectProps) {
  const auto = useId();
  const id = idProp ?? auto;
  const listId = `${id}-list`;
  const [inner, setInner] = useState(defaultValue ?? (placeholder && !required ? "" : (options[0]?.value ?? "")));
  const value = controlled ?? inner;
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [q, setQ] = useState("");
  const [up, setUp] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const hidden = useRef<HTMLInputElement>(null);
  const typed = useRef({ text: "", at: 0 });
  const filterable = searchable ?? options.length > 8;

  const shown = useMemo(() => {
    const t = q.trim().toLowerCase();
    return t ? options.filter((o) => `${o.label} ${o.hint ?? ""} ${o.value}`.toLowerCase().includes(t)) : options;
  }, [options, q]);
  const current = options.find((o) => o.value === value);

  const commit = (v: string) => {
    if (controlled === undefined) setInner(v);
    onChange?.(v);
    // Let React flush the hidden input's value first.
    requestAnimationFrame(() => announce(hidden.current));
  };

  const openList = () => {
    if (disabled) return;
    const r = btn.current?.getBoundingClientRect();
    setUp(!!r && window.innerHeight - r.bottom < 280 && r.top > window.innerHeight - r.bottom);
    setQ("");
    setActive(Math.max(0, options.findIndex((o) => o.value === value)));
    setOpen(true);
  };
  const close = (focus = true) => {
    setOpen(false);
    if (focus) btn.current?.focus();
  };

  useEffect(() => {
    if (!open) return;
    (filterable ? search.current : list.current)?.focus();
    const away = (e: PointerEvent) => {
      if (!wrap.current?.contains(e.target as Node)) close(false);
    };
    document.addEventListener("pointerdown", away);
    return () => document.removeEventListener("pointerdown", away);
  }, [open, filterable]);

  useEffect(() => {
    if (!open) return;
    list.current?.querySelector<HTMLElement>(`[data-i="${active}"]`)?.scrollIntoView({ block: "nearest" });
  }, [active, open]);

  const move = (to: number) => {
    if (!shown.length) return;
    let i = (to + shown.length) % shown.length;
    for (let n = 0; n < shown.length && shown[i]?.disabled; n++) i = (i + (to < active ? -1 : 1) + shown.length) % shown.length;
    setActive(i);
  };

  const listKeys = (e: React.KeyboardEvent) => {
    const jump: Record<string, number> = { ArrowDown: active + 1, ArrowUp: active - 1, Home: 0, End: shown.length - 1 };
    if (e.key in jump) {
      e.preventDefault();
      move(jump[e.key]);
    } else if (e.key === "Enter" || (e.key === " " && !filterable)) {
      e.preventDefault();
      const o = shown[active];
      if (o && !o.disabled) commit(o.value);
      close();
    } else if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      close();
    } else if (e.key === "Tab") close(false);
  };

  // Typing on the closed button jumps to the first option starting with what was typed.
  const typeahead = (key: string) => {
    const now = Date.now();
    typed.current = { text: (now - typed.current.at < 700 ? typed.current.text : "") + key.toLowerCase(), at: now };
    const hit = options.find((o) => !o.disabled && o.label.toLowerCase().startsWith(typed.current.text));
    if (hit) commit(hit.value);
  };

  return (
    <div ref={wrap} className={`a-select${className ? ` ${className}` : ""}`} data-open={open || undefined}>
      {name ? <input ref={hidden} type="hidden" name={name} value={value} form={form} /> : null}
      <button
        ref={btn}
        id={id}
        type="button"
        className="a-select-btn input"
        disabled={disabled}
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-label={ariaLabel}
        aria-labelledby={ariaLabelledby}
        aria-describedby={ariaDescribedby}
        aria-invalid={ariaInvalid || undefined}
        aria-required={required || undefined}
        data-placeholder={!current || undefined}
        onClick={() => (open ? close() : openList())}
        onKeyDown={(e) => {
          if (["ArrowDown", "ArrowUp", "Enter", " "].includes(e.key)) {
            e.preventDefault();
            openList();
          } else if (e.key.length === 1 && !e.metaKey && !e.ctrlKey && !e.altKey) typeahead(e.key);
        }}
      >
        <span className="a-select-v">{current?.label ?? placeholder}</span>
        <svg className="a-select-chev" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
          <path d="M7 10l5 5 5-5" />
        </svg>
      </button>
      {open ? (
        <div className="a-pop a-select-pop" data-up={up || undefined}>
          {filterable ? (
            <input
              ref={search}
              className="a-select-q"
              type="search"
              value={q}
              placeholder="Filter…"
              aria-label="Filter options"
              aria-controls={listId}
              aria-activedescendant={shown[active] ? `${id}-o-${active}` : undefined}
              onChange={(e) => {
                setQ(e.target.value);
                setActive(0);
              }}
              onKeyDown={listKeys}
            />
          ) : null}
          <ul
            ref={list}
            id={listId}
            role="listbox"
            tabIndex={filterable ? -1 : 0}
            aria-labelledby={id}
            aria-activedescendant={!filterable && shown[active] ? `${id}-o-${active}` : undefined}
            onKeyDown={filterable ? undefined : listKeys}
          >
            {shown.length ? (
              shown.map((o, i) => (
                <li
                  key={o.value}
                  id={`${id}-o-${i}`}
                  data-i={i}
                  role="option"
                  aria-selected={o.value === value}
                  aria-disabled={o.disabled || undefined}
                  data-active={i === active || undefined}
                  onPointerMove={() => setActive(i)}
                  onClick={() => {
                    if (o.disabled) return;
                    commit(o.value);
                    close();
                  }}
                >
                  <span>
                    {o.label}
                    {o.hint ? <small>{o.hint}</small> : null}
                  </span>
                  {o.value === value ? (
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
                      <path d="M5 12.5l4.5 4.5L19 7.5" />
                    </svg>
                  ) : null}
                </li>
              ))
            ) : (
              <li className="a-select-none" role="presentation">
                Nothing matches.
              </li>
            )}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
