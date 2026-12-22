"use client";

import "../rich-text/rich-text.css";
import dynamic from "next/dynamic";
import { useCallback, useId, useRef, useState } from "react";
import { useFieldError } from "./editor-form";

/** Same footprint as the editor, so the form does not jump when it arrives. */
function Skeleton() {
  return (
    <div className="rt rt-skeleton" aria-hidden="true">
      <div className="rt-head">
        <div className="rt-tb" />
      </div>
      <div className="rt-body">
        <div className="rt-content" />
      </div>
      <div className="rt-foot" />
    </div>
  );
}

// Tiptap and its extensions load only where a rich-text field is shown, and only in the browser.
const RichTextEditor = dynamic(() => import("../rich-text/editor"), {
  ssr: false,
  loading: () => <Skeleton />,
});

/**
 * A rich-text field (WYSIWYG, Tiptap). The name is historical: it used to be a markdown
 * textarea. It submits `name` as document JSON ("" when empty); a stored markdown value opens
 * converted, with nothing lost, and the server accepts either (richText in form-data.ts).
 */
export function MarkdownField({
  name,
  label,
  defaultValue,
  hint,
  maxLength = 60000,
  placeholder = "Write here, or type / for blocks…",
}: {
  name: string;
  label: string;
  defaultValue?: string | null;
  hint?: string;
  maxLength?: number;
  placeholder?: string;
}) {
  const id = useId();
  const error = useFieldError(name);
  // Controlled, so a form reset after a save never puts back an older value.
  const [value, setValue] = useState(defaultValue ?? "");
  const focus = useRef<(() => void) | null>(null);
  const onReady = useCallback((f: () => void) => {
    focus.current = f;
  }, []);
  const size = maxLength >= 40000 ? "lg" : "md";
  const describedBy = [hint ? `${id}-hint` : "", error ? `${id}-err` : ""].filter(Boolean).join(" ") || undefined;

  return (
    <div className="field rt-field" data-size={size}>
      {/* Names the editable text (aria-labelledby); a click puts the cursor in it. */}
      <label id={`${id}-label`} onClick={() => focus.current?.()}>
        {label}
      </label>
      {hint ? (
        <span id={`${id}-hint`} className="a-hint">
          {hint}
        </span>
      ) : null}
      <input type="hidden" name={name} value={value} />
      <RichTextEditor
        initialValue={defaultValue ?? ""}
        onChange={setValue}
        labelId={`${id}-label`}
        describedBy={describedBy}
        invalid={Boolean(error)}
        maxLength={maxLength}
        placeholder={placeholder}
        onReady={onReady}
      />
      {error ? (
        <p id={`${id}-err`} className="a-err">
          {error}
        </p>
      ) : null}
    </div>
  );
}

/** The same field under its current name. */
export const RichTextField = MarkdownField;

/**
 * The editor without a form field around it, for controlled editors (the site editor's
 * inspector, list items). `value` may be markdown or document JSON; `onChange` gets document
 * JSON ("" when empty). When `value` changes from outside (another section picked, undo), the
 * editor starts over from it; its own edits coming back as `value` don't.
 */
export function RichTextInput({
  value,
  onChange,
  labelId,
  describedBy,
  invalid,
  maxLength = 40000,
  placeholder = "Write here, or type / for blocks…",
}: {
  value: string;
  onChange: (next: string) => void;
  labelId: string;
  describedBy?: string;
  invalid?: boolean;
  maxLength?: number;
  placeholder?: string;
}) {
  const [shown, setShown] = useState(value);
  const [emitted, setEmitted] = useState(value);
  const [generation, setGeneration] = useState(0);
  if (value !== shown) {
    setShown(value);
    if (value !== emitted) setGeneration((g) => g + 1);
  }
  const change = useCallback(
    (next: string) => {
      setEmitted(next);
      onChange(next);
    },
    [onChange],
  );
  return (
    <div className="rt-field" data-size="sm">
      <RichTextEditor
        key={generation}
        initialValue={value}
        onChange={change}
        labelId={labelId}
        describedBy={describedBy}
        invalid={invalid}
        maxLength={maxLength}
        placeholder={placeholder}
      />
    </div>
  );
}
