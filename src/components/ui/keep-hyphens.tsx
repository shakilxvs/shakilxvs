import { Fragment } from "react";

/**
 * A title with its hyphenated words kept whole: browsers may break after a hyphen, which turns
 * "Full-stack Engineer" into "Full-" / "stack Engineer" in a narrow or balanced heading.
 */
export function KeepHyphens({ text }: { text: string }) {
  if (!/\p{L}-\p{L}/u.test(text)) return text;
  return text.split(/(\s+)/).map((part, i) =>
    /\p{L}-\p{L}/u.test(part) ? (
      <span key={i} className="nw">
        {part}
      </span>
    ) : (
      <Fragment key={i}>{part}</Fragment>
    ),
  );
}
