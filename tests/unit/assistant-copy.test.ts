import { describe, expect, it } from "vitest";
import { assistantCopySchema } from "@/modules/assistant/admin-schema";
import { accentVars, DEFAULT_COPY, publicCopy, resolveCopy } from "@/modules/assistant/copy";

describe("resolveCopy", () => {
  it("is the defaults for nothing stored", () => {
    expect(resolveCopy({})).toEqual(DEFAULT_COPY);
    expect(resolveCopy(null)).toEqual(DEFAULT_COPY);
    expect(resolveCopy("junk")).toEqual(DEFAULT_COPY);
  });

  it("keeps valid fields and drops invalid ones field by field", () => {
    const c = resolveCopy({ greeting: "Hello!", subtitle: "", suggestions: ["A", "B"], accent: "red", unknown: 1, launcherLabel: "x".repeat(200) });
    expect(c.greeting).toBe("Hello!");
    expect(c.suggestions).toEqual(["A", "B"]);
    expect(c.subtitle).toBe(DEFAULT_COPY.subtitle); // empty → default
    expect(c.accent).toBe(""); // invalid colour → default
    expect(c.launcherLabel).toBe(DEFAULT_COPY.launcherLabel); // too long → default
    expect(c).not.toHaveProperty("unknown");
  });

  it("keeps today's wording as the defaults", () => {
    expect(DEFAULT_COPY.launcherLabel).toBe("Ask shakilxvs");
    expect(DEFAULT_COPY.suggestions).toEqual(["Which service fits my project?", "Show me SaaS work", "Are you hiring?", "I'd like a quote"]);
    expect(DEFAULT_COPY.privacyNotice).toMatch(/can be wrong/);
  });
});

describe("publicCopy", () => {
  it("never sends the model instructions or search-answer text to the browser", () => {
    const p = publicCopy({ ...DEFAULT_COPY, instructions: "secret tone" });
    expect(JSON.stringify(p)).not.toContain("secret tone");
    expect(p).not.toHaveProperty("fallbackFound");
    expect(p.suggestions).toEqual(DEFAULT_COPY.suggestions);
  });
});

describe("accentVars", () => {
  it("uses the site accent when empty or invalid", () => {
    expect(accentVars("")).toBeUndefined();
    expect(accentVars("#fff")).toBeUndefined();
  });

  it("picks readable text on the accent", () => {
    expect(accentVars("#5b4bd5")).toEqual({ "--accent": "#5b4bd5", "--accent-ink": "#ffffff" });
    expect(accentVars("#ffd84d")?.["--accent-ink"]).toBe("#14111f");
    expect(accentVars("#0a0a0a")?.["--accent-ink"]).toBe("#ffffff");
  });
});

describe("admin text form", () => {
  const form = { ...DEFAULT_COPY, suggestions: "One?\n\n  Two?  \n" };

  it("splits suggestions by line and trims", () => {
    const r = assistantCopySchema.parse(form);
    expect(r.suggestions).toEqual(["One?", "Two?"]);
  });

  it("refuses empty text, too many suggestions and bad colours", () => {
    const bad = assistantCopySchema.safeParse({ ...form, greeting: " ", suggestions: "1\n2\n3\n4\n5\n6\n7", accent: "#12345" });
    expect(bad.success).toBe(false);
    expect(bad.error!.issues.map((i) => i.path[0])).toEqual(expect.arrayContaining(["greeting", "suggestions", "accent"]));
    expect(assistantCopySchema.safeParse({ ...form, suggestions: "" }).success).toBe(false);
  });
});
