import { createHash } from "node:crypto";
import { THEME_SCRIPT } from "../theme/script";
import { EMBED_HOSTS } from "./embed-hosts";

/** sha256 of the inline theme script, so it runs under the strict nonce policy too. */
export const THEME_SCRIPT_HASH = `'sha256-${createHash("sha256").update(THEME_SCRIPT).digest("base64")}'`;

type CspOptions = {
  nonce?: string;
  dev?: boolean;
  preview?: boolean;
  upgrade?: boolean;
  /**
   * The visual editor's page preview (/preview/*): framed by the admin on the same origin, and
   * the public layout's inline <style> tags (theme, block styles) carry no nonce.
   */
  editorFrame?: boolean;
};

/** Vercel's preview toolbar (preview deployments only). */
const VERCEL_LIVE = {
  script: ["https://vercel.live"],
  connect: ["https://vercel.live", "wss://ws-us3.pusher.com"],
  img: ["https://vercel.live", "https://vercel.com"],
  frame: ["https://vercel.live"],
};

/**
 * Signed uploads go straight from the browser to Cloudinary: media in the admin, profile
 * photos in the team hub, and CVs from the public apply page.
 */
const CLOUDINARY_API = "https://api.cloudinary.com";
/** Cloudflare Turnstile (bot check on public forms; static public policy only). */
const TURNSTILE = "https://challenges.cloudflare.com";

/**
 * Builds the Content-Security-Policy.
 * - With a nonce (admin, hub, portal, sign-in: dynamic pages): scripts need the nonce or
 *   the theme hash, plus 'strict-dynamic'. No 'unsafe-inline' scripts.
 * - Without (static public pages, served from the CDN): Next's inline bootstrap scripts
 *   can't carry a per-request nonce, so 'unsafe-inline' is allowed for scripts there.
 *   Those pages render only published content and have no user input sinks.
 */
export function buildCsp({ nonce, dev = false, preview = false, upgrade = false, editorFrame = false }: CspOptions = {}): string {
  const live = preview ? VERCEL_LIVE : { script: [], connect: [], img: [], frame: [] };
  const script = nonce
    ? [`'self'`, `'nonce-${nonce}'`, `'strict-dynamic'`, THEME_SCRIPT_HASH]
    : [`'self'`, `'unsafe-inline'`, TURNSTILE];
  if (dev) script.push(`'unsafe-eval'`);

  const directives: Record<string, string[]> = {
    "default-src": [`'self'`],
    "script-src": [...script, ...live.script],
    "style-src": nonce && !dev && !editorFrame ? [`'self'`, `'nonce-${nonce}'`] : [`'self'`, `'unsafe-inline'`],
    "style-src-attr": [`'unsafe-inline'`],
    // Nonce pages also show private uploads (payment proofs, application files) through a signed api.cloudinary.com link.
    "img-src": [`'self'`, "data:", "blob:", "https://res.cloudinary.com", ...(nonce ? [CLOUDINARY_API] : []), ...live.img],
    "font-src": [`'self'`],
    "connect-src": [`'self'`, CLOUDINARY_API, ...(nonce ? [] : [TURNSTILE]), ...live.connect, ...(dev ? ["ws:"] : [])],
    // Public pages may frame the page builder's Embed block hosts (src/lib/security/embed-hosts.ts).
    // Nonce pages may frame only this origin: the admin's site editor shows /preview/* in a frame.
    "frame-src": nonce ? [`'self'`, ...live.frame] : [TURNSTILE, ...EMBED_HOSTS, ...live.frame],
    "media-src": [`'self'`, "https://res.cloudinary.com"],
    "worker-src": [`'self'`, "blob:"],
    "manifest-src": [`'self'`],
    "object-src": [`'none'`],
    "base-uri": [`'self'`],
    "form-action": [`'self'`],
    "frame-ancestors": [editorFrame ? `'self'` : `'none'`],
  };

  const policy = Object.entries(directives).map(([k, v]) => `${k} ${v.join(" ")}`);
  if (upgrade) policy.push("upgrade-insecure-requests");
  return policy.join("; ");
}

/** Headers sent on every response (next.config.ts). */
export const SECURITY_HEADERS = [
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
  },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
];

/** No framing anywhere except the editor's preview, which only this origin may frame. */
export const FRAME_DENY = { key: "X-Frame-Options", value: "DENY" };
export const FRAME_SAMEORIGIN = { key: "X-Frame-Options", value: "SAMEORIGIN" };

/** The visual site editor's draft preview of a public page (admin only, framed by /admin/editor). */
export const EDITOR_PREVIEW_PREFIX = "/preview";

/** Paths rendered dynamically with a per-request nonce (also guarded by the proxy). */
export const PROTECTED_PREFIXES = ["/admin", "/hub", "/portal", "/account", EDITOR_PREVIEW_PREFIX] as const;
export const NONCE_PREFIXES = [...PROTECTED_PREFIXES, "/sign-in", "/two-factor", "/join"] as const;

export function matchesPrefix(pathname: string, prefixes: readonly string[]) {
  return prefixes.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}
