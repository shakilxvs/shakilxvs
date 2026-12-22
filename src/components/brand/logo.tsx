import { MARK_PATH } from "./mark-path";

type MarkProps = { size?: number; className?: string; title?: string };

const MARK_ID = "sx-mark";

/**
 * The mark's path, once per document (root layout). Every <Mark> points at it with <use>, so the
 * long path is not repeated in the HTML and the RSC payload for each logo on the page.
 */
export function MarkSymbol() {
  return (
    <svg width="0" height="0" aria-hidden="true" focusable="false" style={{ position: "absolute", overflow: "hidden" }}>
      <symbol id={MARK_ID} viewBox="0 0 1024 1024">
        <path fill="currentColor" fillRule="evenodd" d={MARK_PATH} />
      </symbol>
    </svg>
  );
}

/** The brand mark (brand/v4/mark.svg), inline so it inherits `color`. Needs <MarkSymbol /> on the page. */
export function Mark({ size = 32, className, title }: MarkProps) {
  return (
    <svg
      viewBox="0 0 1024 1024"
      width={size}
      height={size}
      className={className}
      role={title ? "img" : undefined}
      aria-hidden={title ? undefined : true}
      aria-label={title}
      focusable="false"
    >
      <use href={`#${MARK_ID}`} />
    </svg>
  );
}

type LogoProps = { className?: string; size?: "sm" | "md" };

/** Mark plus the lowercase "shakilxvs" name in Sora 700. Colour follows currentColor. */
export function Logo({ className, size = "md" }: LogoProps) {
  const mark = size === "sm" ? 32 : 40;
  return (
    <span className={`inline-flex items-center gap-2.5 ${className ?? ""}`}>
      <Mark size={mark} className="block flex-none" />
      <span
        className={`font-display font-bold leading-none tracking-[-0.04em] ${
          size === "sm" ? "text-[20px]" : "text-[23px]"
        }`}
      >
        shakilxvs
      </span>
    </span>
  );
}
