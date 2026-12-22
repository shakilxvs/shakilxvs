import { describe, expect, it } from "vitest";
import { TECH_ICON_PATHS } from "@/modules/tech/icons";
import { TECH, TECH_OPTIONS, findTech, resolveStack } from "@/modules/tech/registry";
import { stackKeys, stackOf } from "@/modules/tech/fields";

describe("tech registry", () => {
  it("has unique keys, and a logo path for every technology that claims one", () => {
    const keys = TECH.map((t) => t.key);
    expect(new Set(keys).size).toBe(keys.length);
    for (const t of TECH) if (t.icon) expect(TECH_ICON_PATHS[t.icon], t.key).toMatch(/^[Mm]/);
    expect(TECH_OPTIONS).toHaveLength(TECH.length);
  });

  it("finds technologies by key, name or alias, ignoring case and punctuation", () => {
    expect(findTech("nextdotjs")?.name).toBe("Next.js");
    expect(findTech("Next.js")?.key).toBe("nextdotjs");
    expect(findTech("postgres")?.key).toBe("postgresql");
    expect(findTech("  TAILWIND ")?.key).toBe("tailwindcss");
    expect(findTech("Something new")).toBeUndefined();
  });

  it("keeps brands without a public logo as names only", () => {
    for (const k of ["aws", "openai", "linkedin", "slack", "bkash"]) expect(findTech(k)?.icon, k).toBeUndefined();
  });

  it("resolves free text into known technologies and plain names, without duplicates", () => {
    expect(resolveStack(["Next.js", "nextjs", "Postgres", "", "Our own queue"])).toEqual([
      { tech: findTech("nextdotjs"), name: "Next.js" },
      { tech: findTech("postgresql"), name: "PostgreSQL" },
      { name: "Our own queue" },
    ]);
  });

  it("round-trips stack field values", () => {
    expect(stackKeys(stackOf("react", "stripe"))).toEqual(["react", "stripe"]);
    expect(stackKeys(undefined)).toEqual([]);
  });
});
