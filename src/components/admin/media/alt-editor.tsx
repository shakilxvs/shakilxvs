"use client";

import { useEffect, useId, useRef, useState } from "react";
import { updateMediaAlt } from "@/modules/media/actions";
import { Icon } from "./icons";
import { MAX_ALT } from "./upload-core";

type SaveState = { s: "idle" } | { s: "saving" } | { s: "saved" } | { s: "error"; message: string };

/**
 * Inline alt text for one library file. Saves on blur or Enter (no button), shows a small
 * "Saved" confirmation, and saves a pending edit if it is unmounted (the picker closes) first.
 * `onSaved` lets the parent keep its copy of the item in step, so a pick carries the new text.
 */
export function AltEditor({
  id,
  alt,
  name,
  kind = "image",
  onSaved,
}: {
  /** The media item's id. */
  id: string;
  /** Its saved alt text. Changes from outside (another editor for the same file) are followed. */
  alt: string;
  /** File name, for the accessible label ("Alt text for photo.jpg"). */
  name: string;
  kind?: string;
  onSaved?: (alt: string) => void;
}) {
  const inputId = useId();
  const statusId = useId();
  const [value, setValue] = useState(alt);
  const [saved, setSaved] = useState(alt);
  const [seen, setSeen] = useState(alt);
  const [focused, setFocused] = useState(false);
  const [state, setState] = useState<SaveState>({ s: "idle" });
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  // Latest values for the unmount flush (refs are written in handlers, never during render).
  const pending = useRef<{ value: string; saved: string }>({ value: alt, saved: alt });

  // Another editor (or the parent) saved a new value: follow it unless this one is being typed in.
  if (alt !== seen) {
    setSeen(alt);
    setSaved(alt);
    if (!focused) setValue(alt);
  }

  useEffect(() => {
    pending.current = { value, saved };
  }, [value, saved]);

  useEffect(
    () => () => {
      clearTimeout(timer.current);
      const { value: v, saved: s } = pending.current;
      if (v.trim() !== s.trim()) void updateMediaAlt(id, v).catch(() => undefined);
    },
    [id],
  );

  const commit = async () => {
    const next = value.trim();
    if (next === saved.trim()) return;
    clearTimeout(timer.current);
    setState({ s: "saving" });
    const r = await updateMediaAlt(id, next).catch(() => ({ ok: false as const, message: "Not saved. Check the connection and try again." }));
    if (!r.ok) return setState({ s: "error", message: r.message });
    setSaved(r.alt);
    setSeen(r.alt);
    pending.current = { value: r.alt, saved: r.alt };
    setValue((v) => (v.trim() === r.alt ? r.alt : v));
    setState({ s: "saved" });
    onSaved?.(r.alt);
    timer.current = setTimeout(() => setState({ s: "idle" }), 2400);
  };

  const label = kind === "image" ? "Alt text" : "Description";
  return (
    <div className="mz-alt" data-state={state.s}>
      <div className="mz-alt-head">
        <label htmlFor={inputId} className="mz-alt-label">
          {label}
          <span className="sr-only"> for {name}</span>
        </label>
        <span id={statusId} className="mz-alt-status" role="status" aria-live="polite">
          {state.s === "saving" ? "Saving…" : null}
          {state.s === "saved" ? (
            <>
              <Icon name="check" size={14} /> Saved
            </>
          ) : null}
        </span>
      </div>
      <input
        id={inputId}
        className="input"
        value={value}
        maxLength={MAX_ALT}
        autoComplete="off"
        spellCheck
        placeholder={kind === "image" ? "Describe what the image shows" : "What this file is"}
        aria-invalid={state.s === "error" || undefined}
        aria-describedby={state.s === "error" ? `${statusId}-err` : undefined}
        onChange={(e) => {
          setValue(e.target.value);
          if (state.s === "error") setState({ s: "idle" });
        }}
        onFocus={() => setFocused(true)}
        onBlur={() => {
          setFocused(false);
          void commit();
        }}
        onKeyDown={(e) => {
          // Enter saves here; it must never submit a surrounding editor form.
          if (e.key === "Enter") {
            e.preventDefault();
            void commit();
          } else if (e.key === "Escape" && value !== saved) {
            // First Escape undoes the edit; a second one closes the dialog as usual.
            e.preventDefault();
            e.stopPropagation();
            setValue(saved);
          }
        }}
      />
      {state.s === "error" ? (
        <p id={`${statusId}-err`} className="mz-alt-err" role="alert">
          {state.message}
        </p>
      ) : null}
    </div>
  );
}
