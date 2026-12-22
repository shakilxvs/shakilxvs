import fs from "node:fs";
import path from "node:path";
import postcss, { type AtRule, type ChildNode, type Root, type Rule } from "postcss";
import { describe, expect, it } from "vitest";

/**
 * Guards against class-name collisions, the bug family behind two live glitches:
 * - /careers: one CSS module defined `.bar` twice (a filter wrapper and a 4px progress bar), so the
 *   filter chips rendered as a 4px clipped strip.
 * - /careers/[slug]/apply: a module set `:global(.sn)` to 72px, written when `.sn` was a big numeral.
 *   The redesign made `.sn` a 30px badge, so the digits spilled out as clipped shards.
 */

const ROOT = path.resolve(import.meta.dirname, "../..");
const SRC = path.join(ROOT, "src");

function walk(dir: string, out: string[] = []): string[] {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else out.push(p);
  }
  return out;
}

const files = walk(SRC);
const cssFiles = files.filter((f) => f.endsWith(".css"));
const moduleFiles = cssFiles.filter((f) => f.endsWith(".module.css"));
const globalFiles = cssFiles.filter((f) => !f.endsWith(".module.css"));
const rel = (f: string) => path.relative(ROOT, f);

/** The at-rule path a rule sits in, e.g. "@media (max-width: 760px) > @layer utilities". */
function context(node: ChildNode): string {
  const parts: string[] = [];
  let p = node.parent as ChildNode | Root | undefined;
  while (p && p.type !== "root") {
    if (p.type === "atrule") parts.unshift(`@${(p as AtRule).name} ${(p as AtRule).params}`);
    else if (p.type === "rule") parts.unshift((p as Rule).selector);
    p = p.parent as ChildNode | Root | undefined;
  }
  return parts.join(" > ");
}

const parse = (f: string) => postcss.parse(fs.readFileSync(f, "utf8"), { from: f });

/** Class names that globals.css (and any other non-module stylesheet) defines. */
const globalClasses = new Set<string>();
for (const f of globalFiles) {
  parse(f).walkRules((r) => {
    for (const m of r.selector.matchAll(/\.(-?[_a-zA-Z][\w-]*)/g)) globalClasses.add(m[1]);
  });
}

describe("CSS class names", () => {
  it("never defines the same lone class twice in one file and one context", () => {
    const dupes: string[] = [];
    for (const f of cssFiles) {
      const seen = new Map<string, number>();
      parse(f).walkRules((r) => {
        // Only a rule for one bare class (".bar"): that is a component's own box, defined once per
        // context. Grouped rules (".a, .b") that share declarations are fine.
        const s = r.selector.trim();
        if (!/^\.[_a-zA-Z][\w-]*$/.test(s)) return;
        const key = `${context(r)} :: ${s}`;
        const line = r.source?.start?.line ?? 0;
        if (seen.has(key)) dupes.push(`${rel(f)}:${line} ${s} (first at line ${seen.get(key)}${context(r) ? `, in ${context(r)}` : ""})`);
        else seen.set(key, line);
      });
    }
    expect(dupes, "Two rules for the same class in one context: merge them, or rename one so two components never share a name").toEqual([]);
  });

  it("only reaches into global classes that exist, and never resizes them from a module", () => {
    // A module may restyle, place or enlarge a global class it hosts (a colour, full width, a bigger
    // tap target), but changing its type breaks when the global class is redesigned: a 72px numeral
    // in what became a 30px badge. Give the element a module class instead.
    const sizing = /^(font|font-size|line-height|overflow|overflow-[xy])$/;
    // Reviewed exceptions: [file, global class, why].
    const allowed: [string, string, string][] = [
      ["src/app/(site)/team/[handle]/profile.module.css", "tag", "bigger tags on the profile, height and type together"],
    ];
    const problems: string[] = [];
    for (const f of moduleFiles) {
      parse(f).walkRules((r) => {
        for (const m of r.selector.matchAll(/:global\(\.(-?[_a-zA-Z][\w-]*)\)/g)) {
          const cls = m[1];
          const at = `${rel(f)}:${r.source?.start?.line ?? 0}`;
          if (!globalClasses.has(cls)) {
            problems.push(`${at} :global(.${cls}) names a class no global stylesheet defines`);
            continue;
          }
          // The global class must be the rule's subject (last compound) for a declaration to resize it.
          const subject = r.selector.split(",").some((s) => new RegExp(`:global\\(\\.${cls}\\)\\s*$`).test(s.trim()));
          if (!subject) continue;
          const resized = r.nodes.some((n) => n.type === "decl" && sizing.test(n.prop));
          if (resized && !allowed.some(([file, c]) => file === rel(f) && c === cls)) {
            problems.push(`${at} resizes the global .${cls} from a module`);
          }
        }
      });
    }
    expect(problems, "Give the element its own module class instead of reaching into a global one").toEqual([]);
  });
});
