import { MARK_PATH } from "./mark-path";

type MarkProps = { size?: number; className?: string; title?: string };

/** The brand mark (brand/v4/mark.svg), inlined so it inherits `color`. */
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
      <path fill="currentColor" fillRule="evenodd" d={MARK_PATH} />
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
