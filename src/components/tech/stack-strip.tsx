import { TECH_ICON_FILES } from "@/modules/tech/icon-files";
import { resolveStack, type Tech } from "@/modules/tech/registry";
import x from "./stack-strip.module.css";

/** A technology's logo (Simple Icons, CC0), drawn in currentColor. Nothing when it has none. */
export function TechLogo({ tech, size = 18, className }: { tech: Tech | undefined; size?: number; className?: string }) {
  const file = tech?.icon ? TECH_ICON_FILES[tech.icon] : undefined;
  if (!file) return null;
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} className={className} aria-hidden="true" focusable="false">
      <use href={`${file}#i`} fill="currentColor" />
    </svg>
  );
}

/**
 * A row of technologies: logo and name for each one the site knows, the name alone for the rest.
 * `items` are stored keys or free-text names (a project's stack). Renders nothing when empty.
 */
export function StackStrip({ items, label, size = "md", className }: { items: readonly string[]; label?: string; size?: "sm" | "md"; className?: string }) {
  const list = resolveStack(items);
  if (!list.length) return null;
  return (
    <ul className={`${x.strip} ${size === "sm" ? x.sm : ""} ${className ?? ""}`} aria-label={label}>
      {list.map(({ tech, name }) => (
        <li key={tech?.key ?? name} className={x.chip}>
          <TechLogo tech={tech} size={size === "sm" ? 14 : 16} className={x.logo} />
          <span>{name}</span>
        </li>
      ))}
    </ul>
  );
}
