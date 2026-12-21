"use client";

import { useId, useMemo, useState } from "react";
import { InlineText } from "@/components/ui/inline-text";
import { markdownToBlocks } from "@/lib/markdown";
import { useFieldError } from "./editor-form";

/** Markdown body with a live preview of exactly what the public page will render. */
export function MarkdownField({
  name,
  label,
  defaultValue,
  hint = "## Heading, ### Subheading, > quote, - list, 1. list, **bold**, *italic*, [link](https://…). Blank line between paragraphs.",
  maxLength = 60000,
}: {
  name: string;
  label: string;
  defaultValue?: string | null;
  hint?: string;
  maxLength?: number;
}) {
  const id = useId();
  const error = useFieldError(name);
  const [value, setValue] = useState(defaultValue ?? "");
  const blocks = useMemo(() => markdownToBlocks(value), [value]);
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <span id={`${id}-hint`} className="a-hint">
        {hint}
      </span>
      <div className="a-md">
        <textarea
          id={id}
          className="input"
          name={name}
          value={value}
          maxLength={maxLength}
          onChange={(e) => setValue(e.target.value)}
          aria-describedby={`${id}-hint${error ? ` ${id}-err` : ""}`}
          aria-invalid={error ? true : undefined}
        />
        <div className="a-preview" aria-label="Preview" role="region" aria-live="off">
          {blocks.length ? (
            blocks.map((b, i) => {
              switch (b.type) {
                case "h2":
                  return (
                    <h2 key={i}>
                      <InlineText text={b.text} />
                    </h2>
                  );
                case "h3":
                  return (
                    <h3 key={i}>
                      <InlineText text={b.text} />
                    </h3>
                  );
                case "blockquote":
                  return (
                    <blockquote key={i}>
                      <InlineText text={b.text} />
                    </blockquote>
                  );
                case "ul":
                case "ol": {
                  const List = b.type;
                  return (
                    <List key={i}>
                      {b.items.map((it, j) => (
                        <li key={j}>
                          <InlineText text={it} />
                        </li>
                      ))}
                    </List>
                  );
                }
                default:
                  return (
                    <p key={i}>
                      <InlineText text={b.text} />
                    </p>
                  );
              }
            })
          ) : (
            <p className="a-hint">The preview appears here.</p>
          )}
        </div>
      </div>
      {error ? (
        <p id={`${id}-err`} className="a-err">
          {error}
        </p>
      ) : null}
    </div>
  );
}
