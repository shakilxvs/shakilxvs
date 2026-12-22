import type { Field, LinkValue } from "./fields";
import { SYSTEM_COPY } from "@/lib/copy/system";
import { parseProps } from "./fields";

/**
 * Site-wide content edited under Admin → Site: header nav, footer, contact details,
 * announcement bar, 404/500 copy. Defaults are today's exact copy; a null DB column means
 * "use the default". Pure module (admin + public).
 */

export type NavItem = { label: string; href: string; children: LinkValue[] };
export type NavGlobal = { items: NavItem[]; cta: LinkValue };
export type FooterGlobal = {
  tagline: string;
  showNewsletter: boolean;
  columns: { title: string; links: LinkValue[] }[];
  copyright: string;
  legal: LinkValue[];
  handleLine: string;
};
export type ContactGlobal = { city: string; country: string; phone: string; address: string };
export type AnnouncementGlobal = { enabled: boolean; text: string; link: LinkValue; tone: "accent" | "deep" };
export type ErrorPagesGlobal = {
  notFound: { kicker: string; lines: string[]; lead: string; home: string; links: LinkValue[]; metaTitle: string; linksLabel: string };
  /** `reference` holds `{digest}`; `contact` is the Contact button. */
  serverError: { kicker: string; lines: string[]; lead: string; retry: string; home: string; reference: string; contact: string };
};

/** Where the shop link goes. Rendered only while the shop is on (Settings → Shop), as the shop's home URL. */
export const SHOP_HREF = "/shop";
export const CAREERS_HREF = "/careers";

const linkList = (key: string, label: string, max = 12, hint?: string): Field => ({
  key,
  label,
  hint,
  kind: "list",
  max,
  itemLabel: "Link",
  fields: [
    { key: "label", label: "Label", kind: "text", max: 60 },
    { key: "href", label: "Link", kind: "url", required: true },
  ],
});

export const NAV_FIELDS: Field[] = [
  {
    key: "items",
    label: "Header menu",
    kind: "list",
    max: 9,
    itemLabel: "Menu item",
    hint: "Careers stays in the footer, and the shop link lives only in the footer.",
    fields: [
      { key: "label", label: "Label", kind: "text", max: 40 },
      { key: "href", label: "Link", kind: "url", required: true },
      linkList("children", "Sub-items (optional dropdown)", 8),
    ],
  },
  { key: "cta", label: "Header button", kind: "link" },
];

export const FOOTER_FIELDS: Field[] = [
  { key: "tagline", label: "Line under the email", kind: "textarea", max: 200, rows: 2 },
  { key: "showNewsletter", label: "Show the newsletter sign-up", kind: "bool" },
  {
    key: "columns",
    label: "Link columns",
    kind: "list",
    max: 4,
    itemLabel: "Column",
    hint: `A link to ${SHOP_HREF} shows only while the shop is on. Keep a link to ${CAREERS_HREF} here.`,
    fields: [{ key: "title", label: "Column title", kind: "text", max: 40 }, linkList("links", "Links", 12)],
  },
  { key: "copyright", label: "Copyright line", kind: "text", max: 160, hint: "{year} becomes the current year." },
  linkList("legal", "Legal links", 6),
  { key: "handleLine", label: "Handle line", kind: "text", max: 80 },
];

export const CONTACT_FIELDS: Field[] = [
  { key: "city", label: "City", kind: "text", max: 60 },
  { key: "country", label: "Country", kind: "text", max: 60 },
  { key: "phone", label: "Phone (optional)", kind: "text", max: 40 },
  { key: "address", label: "Address (optional)", kind: "textarea", max: 300, rows: 2 },
];

export const ANNOUNCEMENT_FIELDS: Field[] = [
  { key: "enabled", label: "Show the announcement bar", kind: "bool" },
  { key: "text", label: "Message", kind: "text", max: 160 },
  { key: "link", label: "Link (optional)", kind: "link" },
  {
    key: "tone",
    label: "Colour",
    kind: "select",
    options: [
      { value: "accent", label: "Accent" },
      { value: "deep", label: "Dark" },
    ],
  },
];

export const ERROR_FIELDS: Field[] = [
  {
    key: "notFound",
    label: "Page not found (404)",
    kind: "list",
    max: 1,
    itemLabel: "404 page",
    fields: [
      { key: "kicker", label: "Kicker", kind: "text", max: 20 },
      { key: "lines", label: "Headline lines", kind: "lines", max: 4 },
      { key: "lead", label: "Intro", kind: "textarea", max: 300, rows: 2 },
      { key: "home", label: "Home button", kind: "text", max: 40 },
      linkList("links", "Suggested pages", 6),
      { key: "metaTitle", label: "Browser tab title", kind: "text", max: 80, hint: "Empty uses “Page not found”." },
      { key: "linksLabel", label: "Links name for screen readers", kind: "text", max: 60, hint: "Names the row of buttons. Empty uses “Suggested pages”." },
    ],
  },
  {
    key: "serverError",
    label: "Something went wrong (500)",
    kind: "list",
    max: 1,
    itemLabel: "Error page",
    fields: [
      { key: "kicker", label: "Kicker", kind: "text", max: 20 },
      { key: "lines", label: "Headline lines", kind: "lines", max: 4 },
      { key: "lead", label: "Intro", kind: "textarea", max: 300, rows: 2 },
      { key: "retry", label: "Retry button", kind: "text", max: 40 },
      { key: "home", label: "Home button", kind: "text", max: 40 },
      {
        key: "reference",
        label: "Reference sentence",
        kind: "text",
        max: 200,
        hint: "After the intro when the error has a code; {digest} is the code. Used by the error page outside the site's own layout (shop, account) when it can read these words.",
      },
      { key: "contact", label: "Contact button", kind: "text", max: 40, hint: "On that same page, next to the home button." },
    ],
  },
];

export const DEFAULT_NAV: NavGlobal = {
  items: [
    { label: "Services", href: "/services", children: [] },
    { label: "Work", href: "/work", children: [] },
    { label: "About", href: "/about", children: [] },
    { label: "Insights", href: "/insights", children: [] },
    { label: "Log", href: "/log", children: [] },
  ],
  cta: { label: "Start a project", href: "/contact" },
};

export const DEFAULT_FOOTER: FooterGlobal = {
  tagline: "A product and technology studio in Dhaka, working worldwide.",
  showNewsletter: true,
  columns: [
    {
      title: "Studio",
      links: [
        { label: "About", href: "/about" },
        { label: "Work", href: "/work" },
        { label: "Team", href: "/team" },
        { label: "Careers", href: "/careers" },
        { label: "Insights", href: "/insights" },
        { label: "Log", href: "/log" },
        { label: "Shop", href: SHOP_HREF },
      ],
    },
    {
      title: "Services",
      links: [
        { label: "Product Engineering", href: "/services/product-engineering" },
        { label: "Commerce Engineering", href: "/services/commerce-engineering" },
        { label: "Websites & Platforms", href: "/services/websites-platforms" },
        { label: "AI & Automation", href: "/services/ai-automation" },
        { label: "Growth Marketing", href: "/services/growth-marketing" },
        { label: "Creative Studio", href: "/services/creative-studio" },
      ],
    },
    {
      title: "Clients",
      links: [
        { label: "Contact", href: "/contact" },
        { label: "Pay an invoice", href: "/pay" },
        { label: "Client login", href: "/portal" },
      ],
    },
  ],
  copyright: "© {year} shakilxvs. Founded by Shakil Ahmed.",
  legal: [
    { label: "Privacy", href: "/privacy" },
    { label: "Terms", href: "/terms" },
  ],
  handleLine: "Everywhere as @shakilxvs",
};

export const DEFAULT_CONTACT: ContactGlobal = { city: "Dhaka", country: "Bangladesh", phone: "", address: "" };

export const DEFAULT_ANNOUNCEMENT: AnnouncementGlobal = { enabled: false, text: "", link: { label: "", href: "" }, tone: "accent" };

/** Seeded from SYSTEM_COPY, which app/error.tsx and global-error.tsx (outside the site) also use. */
export const DEFAULT_ERRORS: ErrorPagesGlobal = {
  notFound: {
    kicker: SYSTEM_COPY.notFound.kicker,
    lines: [...SYSTEM_COPY.notFound.titleLines],
    lead: SYSTEM_COPY.notFound.lead,
    home: SYSTEM_COPY.notFound.home,
    links: SYSTEM_COPY.notFound.links.map(([label, href]) => ({ label, href })),
    metaTitle: SYSTEM_COPY.notFound.metaTitle,
    linksLabel: SYSTEM_COPY.notFound.linksLabel,
  },
  serverError: {
    kicker: SYSTEM_COPY.error.kicker,
    lines: [SYSTEM_COPY.error.title],
    lead: SYSTEM_COPY.error.lead,
    retry: SYSTEM_COPY.error.retry,
    home: SYSTEM_COPY.error.home,
    reference: SYSTEM_COPY.error.referenceText,
    contact: SYSTEM_COPY.error.contact,
  },
};

/** The editable globals, their fields and defaults, keyed by their site_settings column. */
export const GLOBALS = {
  nav: { label: "Header menu", fields: NAV_FIELDS, defaults: DEFAULT_NAV },
  footer: { label: "Footer", fields: FOOTER_FIELDS, defaults: DEFAULT_FOOTER },
  contact: { label: "Contact details", fields: CONTACT_FIELDS, defaults: DEFAULT_CONTACT },
  announcement: { label: "Announcement bar", fields: ANNOUNCEMENT_FIELDS, defaults: DEFAULT_ANNOUNCEMENT },
  errorPages: { label: "Error pages", fields: ERROR_FIELDS, defaults: DEFAULT_ERRORS },
} as const;

export type GlobalKey = keyof typeof GLOBALS;
export const GLOBAL_KEYS = Object.keys(GLOBALS) as GlobalKey[];

/**
 * Error pages are edited as one-item lists (so the generic editor can show a group); stored and
 * read as plain objects.
 */
function toEditable(key: GlobalKey, v: unknown): Record<string, unknown> {
  if (key !== "errorPages") return v as Record<string, unknown>;
  const e = v as ErrorPagesGlobal;
  return { notFound: [e.notFound], serverError: [e.serverError] };
}
function fromEditable(key: GlobalKey, v: Record<string, unknown>): unknown {
  if (key !== "errorPages") return v;
  const d = DEFAULT_ERRORS;
  return { notFound: (v.notFound as unknown[])[0] ?? d.notFound, serverError: (v.serverError as unknown[])[0] ?? d.serverError };
}

export function editableGlobal(key: GlobalKey, stored: unknown): Record<string, unknown> {
  return toEditable(key, resolveGlobal(key, stored));
}

/** Validates an edited global; returns the value to store or field errors. */
export function parseGlobal(key: GlobalKey, input: unknown) {
  const g = GLOBALS[key];
  const r = parseProps(g.fields, toEditable(key, g.defaults), input);
  if (!r.ok) return r;
  const value = fromEditable(key, r.value as Record<string, unknown>);
  const rules = key === "nav" ? navRules(value as NavGlobal, null) : key === "footer" ? navRules(null, value as FooterGlobal) : [];
  if (rules.length) return { ok: false as const, errors: rules.map((message) => ({ path: key, message })) };
  return { ok: true as const, value };
}

/**
 * Error pages saved before a field existed: each page's stored words over its defaults, so a new
 * field (the 404 tab title, the 500 reference sentence) starts from its default, not empty.
 */
function withErrorDefaults(stored: object): object {
  const s = stored as Partial<Record<keyof ErrorPagesGlobal, unknown>>;
  const page = <P extends keyof ErrorPagesGlobal>(p: P) =>
    s[p] && typeof s[p] === "object" && !Array.isArray(s[p]) ? { ...DEFAULT_ERRORS[p], ...(s[p] as object) } : s[p];
  return { ...stored, ...("notFound" in s ? { notFound: page("notFound") } : {}), ...("serverError" in s ? { serverError: page("serverError") } : {}) };
}

/** A stored global over its defaults. Anything invalid falls back to the default. */
export function resolveGlobal<K extends GlobalKey>(key: K, stored: unknown): (typeof GLOBALS)[K]["defaults"] {
  const g = GLOBALS[key];
  if (!stored || typeof stored !== "object") return g.defaults;
  const own = key === "errorPages" ? withErrorDefaults(stored) : stored;
  const r = parseProps(g.fields, toEditable(key, g.defaults), toEditable(key, { ...g.defaults, ...own }));
  return (r.ok ? fromEditable(key, r.value as Record<string, unknown>) : g.defaults) as (typeof GLOBALS)[K]["defaults"];
}

const pathOf = (href: string) => href.replace(/^https?:\/\/[^/]+/i, "").split(/[?#]/)[0].replace(/\/$/, "") || "/";
const isShop = (href: string) => pathOf(href) === SHOP_HREF || pathOf(href).startsWith(`${SHOP_HREF}/`);
const isCareers = (href: string) => pathOf(href) === CAREERS_HREF;

/**
 * The owner's menu rules:
 * - Careers sits in the footer, not the header (and the footer must keep it).
 * - The shop link lives only in the footer (shown there only while the shop is on).
 * Pass null to skip a part.
 */
export function navRules(nav: NavGlobal | null, footer: FooterGlobal | null): string[] {
  const errors: string[] = [];
  if (nav) {
    const all = nav.items.flatMap((i) => [i, ...i.children]);
    if (all.some((l) => isCareers(l.href))) errors.push("Careers sits in the footer. Remove it from the header menu.");
    if (all.some((l) => isShop(l.href)) || isShop(nav.cta.href)) errors.push("The shop link lives only in the footer.");
  }
  if (footer && !footer.columns.some((c) => c.links.some((l) => isCareers(l.href)))) {
    errors.push("Keep a Careers link (/careers) in one of the footer columns.");
  }
  return errors;
}

/** Footer columns as shown: shop links dropped while the shop is off, else pointed at the shop's home. */
export function visibleFooterColumns(footer: FooterGlobal, shopOn: boolean, shopHome: string, portalOpen = true) {
  return footer.columns.map((c) => ({
    title: c.title,
    links: withoutClosedPortal(c.links, portalOpen)
      .filter((l) => shopOn || !isShop(l.href))
      .map((l) => (isShop(l.href) && pathOf(l.href) === SHOP_HREF ? { ...l, href: shopHome } : l)),
  }));
}

export const PORTAL_HREF = "/portal";

/** Drops links into the client portal while no client account exists (it would be a dead end). */
export function withoutClosedPortal<L extends { href: string }>(links: L[], portalOpen: boolean): L[] {
  return portalOpen ? links : links.filter((l) => pathOf(l.href) !== PORTAL_HREF && !pathOf(l.href).startsWith(`${PORTAL_HREF}/`));
}

export function copyrightLine(text: string, year = new Date().getFullYear()) {
  return text.replaceAll("{year}", String(year));
}
