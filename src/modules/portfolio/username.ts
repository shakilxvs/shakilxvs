/**
 * Portfolio usernames: the `<name>` in `<name>.shakilxvs.com`. Pure (no imports), so the
 * Cloudflare Worker bundles this same file and both sides agree on what a username is.
 */

/** Names that are, or may one day be, our own subdomains or system words. Never a portfolio. */
export const RESERVED_USERNAMES: ReadonlySet<string> = new Set([
  // live or planned hosts
  "www", "shop", "task", "tasks", "mail", "email", "send", "rsend", "smtp", "imap", "pop", "pop3", "mx",
  "admin", "api", "app", "apps", "hub", "portal", "dais", "status", "blog", "help", "support", "docs",
  "dev", "staging", "stage", "preview", "next", "test", "demo", "beta", "alpha", "sandbox", "local", "localhost",
  // studio areas and routes
  "team", "careers", "jobs", "work", "projects", "insights", "log", "about", "identity", "contact", "pay", "invoice",
  "invoices", "services", "account", "accounts", "join", "login", "signin", "sign-in", "signup", "sign-up",
  "auth", "oauth", "sso", "id", "me", "you", "my", "dashboard", "console", "panel", "settings",
  "static", "assets", "cdn", "media", "img", "images", "files", "file", "download", "downloads", "upload",
  "uploads", "fonts", "u", "p", "go", "link", "links", "l", "r", "s", "x",
  // infrastructure
  "ns", "ns1", "ns2", "dns", "ftp", "sftp", "ssh", "vpn", "proxy", "gateway", "edge", "origin", "server",
  "webmail", "autodiscover", "autoconfig", "postmaster", "hostmaster", "abuse", "noreply", "no-reply",
  "security", "privacy", "terms", "legal", "billing", "store", "checkout", "cart", "news", "press",
  "about-us", "home", "index", "root", "system", "official", "shakilxvs", "xvs", "studio",
  "null", "undefined", "anonymous", "everyone", "info", "hello", "hey", "office", "sales", "marketing",
  "_dmarc", "_domainkey", "firebase1", "firebase2", "resend", "cf2024-1",
]);

export const USERNAME_MIN = 3;
export const USERNAME_MAX = 30;

/** Lowercase, trims, turns spaces and underscores into dashes. Does not validate. */
export function normalizeUsername(input: string): string {
  return input
    .trim()
    .toLowerCase()
    .replace(/[\s_.]+/g, "-")
    .replace(/[^a-z0-9-]/g, "")
    .replace(/-{2,}/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, USERNAME_MAX);
}

export type UsernameCheck = { ok: true } | { ok: false; reason: "length" | "chars" | "reserved"; message: string };

/**
 * A valid DNS label we are willing to hand out: 3 to 30 characters, a to z, 0 to 9 and single
 * dashes, starting with a letter and not ending with a dash. "xn--" style double dashes are
 * refused, so no name can be read as punycode.
 */
export function checkUsername(name: string): UsernameCheck {
  if (name.length < USERNAME_MIN || name.length > USERNAME_MAX) {
    return { ok: false, reason: "length", message: `Use ${USERNAME_MIN} to ${USERNAME_MAX} characters.` };
  }
  if (!/^[a-z][a-z0-9]*(-[a-z0-9]+)*$/.test(name)) {
    return { ok: false, reason: "chars", message: "Use lowercase letters, numbers and single dashes, starting with a letter." };
  }
  if (RESERVED_USERNAMES.has(name)) return { ok: false, reason: "reserved", message: "That name is reserved. Try another." };
  return { ok: true };
}
