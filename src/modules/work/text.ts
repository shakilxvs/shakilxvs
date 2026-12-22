import sanitizeHtml from "sanitize-html";

/**
 * Task description HTML: the same allow-list as XVSTask `src/taskRichText.js`, so imported
 * descriptions render the same. Stored sanitised on every write, and sanitised again on
 * render. Also: business websites (XVSTask `businessWebsite.js`) and notification lists.
 */

const TAGS = [
  "a", "b", "blockquote", "br", "caption", "code", "del", "div", "em",
  "h1", "h2", "h3", "h4", "h5", "h6", "hr", "i", "li", "mark",
  "ol", "p", "pre", "s", "span", "strong", "sub", "sup", "table",
  "tbody", "td", "tfoot", "th", "thead", "tr", "u", "ul",
];

const COLOR = /^(?:#[0-9a-f]{3,8}|rgba?\([\d\s.,%]+\)|[a-z]{3,24})$/i;

const OPTIONS: sanitizeHtml.IOptions = {
  allowedTags: TAGS,
  allowedAttributes: {
    "*": ["style"],
    a: ["href", "target", "rel"],
    ol: ["start", "type"],
    td: ["colspan", "rowspan", "align"],
    th: ["colspan", "rowspan", "align"],
    table: ["border", "cellpadding", "cellspacing"],
  },
  allowedStyles: {
    "*": {
      color: [COLOR],
      "background-color": [COLOR],
      "font-weight": [/^(?:normal|bold|[1-9]00)$/i],
      "font-style": [/^(?:normal|italic|oblique)$/i],
      "text-decoration": [/^(?:none|underline|line-through|overline)(?:\s+(?:underline|line-through|overline))*$/i],
      "text-align": [/^(?:left|center|right|justify)$/i],
      "font-size": [/^\d{1,3}(?:\.\d+)?(?:px|pt|em|rem|%)$/i],
      "list-style-type": [/^(?:disc|circle|square|decimal|lower-alpha|upper-alpha|lower-roman|upper-roman)$/i],
    },
  },
  allowedSchemes: ["http", "https", "mailto", "tel"],
  allowProtocolRelative: false,
  enforceHtmlBoundary: true,
  transformTags: {
    a: (tagName, attribs) => ({ tagName, attribs: { ...attribs, target: "_blank", rel: "noopener noreferrer" } }),
  },
};

export function sanitizeDescription(value: unknown): string {
  return sanitizeHtml(String(value ?? ""), OPTIONS).trim();
}

function decodeEntities(value: string): string {
  const cp = (n: number) => (Number.isFinite(n) && n >= 0 && n <= 0x10ffff ? String.fromCodePoint(n) : "");
  return value
    .replace(/&nbsp;/gi, " ")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#(\d+);/g, (_, c) => cp(Number(c)))
    .replace(/&#x([0-9a-f]+);/gi, (_, c) => cp(Number.parseInt(c, 16)))
    .replace(/&amp;/gi, "&");
}

/** Plain text for emails and previews. */
export function descriptionToText(value: unknown): string {
  let html = sanitizeDescription(value);
  html = html.replace(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi, (_, attrs: string, label: string) => {
    const href = attrs.match(/\bhref="([^"]*)"/i)?.[1];
    const visible = label.replace(/<[^>]*>/g, "");
    const url = href ? decodeEntities(href) : "";
    return url && url !== visible ? `${visible} (${url})` : visible || url;
  });
  html = html
    .replace(/<\/?(?:h[1-6]|strong|b|em|i|s|del|mark)\b[^>]*>/gi, "")
    .replace(/<br\s*\/?\s*>/gi, "\n")
    .replace(/<li\b[^>]*>/gi, "\n• ")
    .replace(/<\/li>/gi, "\n")
    .replace(/<blockquote\b[^>]*>/gi, "\n> ")
    .replace(/<\/blockquote>/gi, "\n")
    .replace(/<\/(?:p|div|pre|tr|ul|ol|table|thead|tbody|tfoot)>/gi, "\n")
    .replace(/<(?:p|div|pre|tr|ul|ol|table|thead|tbody|tfoot)\b[^>]*>/gi, "")
    .replace(/<t[dh]\b[^>]*>/gi, " | ")
    .replace(/<\/t[dh]>/gi, "")
    .replace(/<[^>]*>/g, "");
  return decodeEntities(html)
    .replace(/\u00a0/g, " ")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n[ \t]+/g, "\n")
    .replace(/[ \t]{2,}/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function truncate(text: string, max: number): string {
  const chars = Array.from(text);
  return chars.length <= max ? text : `${chars.slice(0, Math.max(0, max - 1)).join("").trimEnd()}…`;
}

// ------------------------------------------------------------------ websites

export class InputError extends Error {}

/** Normalise an optional business website (https:// added when missing). Null when empty. */
export function normalizeWebsite(value: unknown): string | null {
  const raw = String(value ?? "").trim();
  if (!raw) return null;
  if (raw.length > 2048) throw new InputError("Website URL must be 2,048 characters or fewer.");
  const candidate = /^[a-z][a-z0-9+.-]*:\/\//i.test(raw) ? raw : `https://${raw}`;
  let url: URL;
  try {
    url = new URL(candidate);
  } catch {
    throw new InputError("Enter a valid website URL, such as https://example.com.");
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") throw new InputError("Website URLs must start with http:// or https://.");
  if (!url.hostname || url.username || url.password) throw new InputError("Enter a public website URL without a username or password.");
  return url.toString();
}

/** Website host for display and the favicon (served from our own origin's img policy). */
export function websiteHost(value: string | null): string | null {
  if (!value) return null;
  try {
    return new URL(value).hostname;
  } catch {
    return null;
  }
}

// ------------------------------------------------------------------ notification lists

const EMAIL = /^[^\s@,;<>"]+@[^\s@,;<>"]+\.[^\s@,;<>"]+$/;

/**
 * A comma/semicolon/space separated list -> lowercase, de-duplicated addresses.
 * Invalid entries are returned separately (never dropped silently).
 */
export function parseEmailList(value: unknown): { emails: string[]; invalid: string[] } {
  const parts = String(value ?? "")
    .split(/[;,\s]+/)
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  const emails: string[] = [];
  const invalid: string[] = [];
  for (const p of parts) {
    if (!EMAIL.test(p) || p.length > 254) invalid.push(p);
    else if (!emails.includes(p)) emails.push(p);
  }
  return { emails, invalid };
}
