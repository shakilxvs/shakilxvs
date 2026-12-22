import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { THEME_SCRIPT_HASH, buildCsp, matchesPrefix, NONCE_PREFIXES } from "@/lib/security/csp";
import { THEME_SCRIPT } from "@/lib/theme/script";
import { EMBED_HOSTS } from "@/lib/security/embed-hosts";

const directive = (csp: string, name: string) => csp.split("; ").find((d) => d.startsWith(`${name} `)) ?? "";

describe("CSP", () => {
  it("uses nonce + strict-dynamic and no unsafe-inline scripts on protected pages", () => {
    const csp = buildCsp({ nonce: "abc" });
    const script = directive(csp, "script-src");
    expect(script).toContain("'nonce-abc'");
    expect(script).toContain("'strict-dynamic'");
    expect(script).not.toContain("unsafe-inline");
    expect(script).not.toContain("unsafe-eval");
    expect(script).toContain(THEME_SCRIPT_HASH);
  });

  it("hashes the exact theme script", () => {
    const expected = createHash("sha256").update(THEME_SCRIPT).digest("base64");
    expect(THEME_SCRIPT_HASH).toBe(`'sha256-${expected}'`);
  });

  it("forbids framing, plugins and foreign form posts outside the editor preview", () => {
    for (const csp of [buildCsp(), buildCsp({ nonce: "n" })]) {
      expect(directive(csp, "frame-ancestors")).toBe("frame-ancestors 'none'");
      expect(directive(csp, "object-src")).toBe("object-src 'none'");
      expect(directive(csp, "form-action")).toBe("form-action 'self'");
      expect(directive(csp, "base-uri")).toBe("base-uri 'self'");
    }
  });

  it("allows Turnstile only on the static public policy", () => {
    const pub = buildCsp();
    expect(directive(pub, "script-src")).toContain("https://challenges.cloudflare.com");
    expect(directive(pub, "frame-src")).toBe(`frame-src https://challenges.cloudflare.com ${EMBED_HOSTS.join(" ")}`);
    const strict = buildCsp({ nonce: "n" });
    expect(strict).not.toContain("challenges.cloudflare.com");
    // Protected pages may frame only their own origin (the site editor's live preview).
    expect(directive(strict, "frame-src")).toBe("frame-src 'self'");
  });

  it("lets only the editor preview be framed, and only by the site itself", () => {
    const frame = buildCsp({ nonce: "n", editorFrame: true });
    expect(directive(frame, "frame-ancestors")).toBe("frame-ancestors 'self'");
    expect(directive(frame, "script-src")).toContain("'nonce-n'");
    expect(directive(frame, "script-src")).not.toContain("unsafe-inline");
    expect(matchesPrefix("/preview/home", NONCE_PREFIXES)).toBe(true);
    expect(matchesPrefix("/previews", NONCE_PREFIXES)).toBe(false);
  });

  it("lets public pages frame only the page builder's embed hosts", () => {
    const frame = directive(buildCsp(), "frame-src");
    for (const host of EMBED_HOSTS) expect(frame).toContain(host);
    expect(frame).not.toContain("*");
    expect(directive(buildCsp({ nonce: "n" }), "frame-src")).not.toContain("youtube");
  });

  it("allows eval only in development", () => {
    expect(buildCsp({ nonce: "n", dev: true })).toContain("'unsafe-eval'");
    expect(buildCsp({ nonce: "n" })).not.toContain("'unsafe-eval'");
  });

  it("covers the protected areas", () => {
    for (const p of ["/admin", "/admin/x", "/hub", "/portal/inv", "/sign-in", "/account/two-factor"]) {
      expect(matchesPrefix(p, NONCE_PREFIXES)).toBe(true);
    }
    expect(matchesPrefix("/administrator", NONCE_PREFIXES)).toBe(false);
    expect(matchesPrefix("/", NONCE_PREFIXES)).toBe(false);
  });
});
