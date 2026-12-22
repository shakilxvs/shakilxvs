/**
 * Contact routes: the six ways in on /contact. Zod-free on purpose: the contact panel imports this
 * on the client, and the server re-validates with ./contact-schema. The words visitors see are
 * editable (Admin → Texts → Contact routes, via ./route-copy); this wording is what is stored.
 *
 * "project" keeps the five-step brief; the other five use one short form with a few fields of their
 * own. Every route saves to the inbox with its own inquiry type.
 */

/** Inquiry types as stored (`inquiry_type`). `support` is the older catch-all, kept for old rows. */
export const INQUIRY_TYPE_LABELS = {
  project: "Project",
  general: "General",
  partnership: "Business partnership",
  consultation: "Technical consultation",
  client_support: "Client support",
  project_support: "Existing project support",
  support: "Support",
} as const satisfies Record<string, string>;

export type InquiryTypeValue = keyof typeof INQUIRY_TYPE_LABELS;

export function inquiryTypeLabel(type: string): string {
  return (INQUIRY_TYPE_LABELS as Record<string, string>)[type] ?? type.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase());
}

export type ContactField =
  | { name: string; label: string; kind: "text"; max: number; required?: boolean; hint?: string; placeholder?: string }
  | { name: string; label: string; kind: "url"; required?: boolean; hint?: string; placeholder?: string }
  | {
      name: string;
      label: string;
      kind: "select";
      options: readonly string[];
      /** What visitors see for each option (same order); the option itself is what is sent and stored. */
      optionLabels?: readonly string[];
      required?: boolean;
      hint?: string;
      defaultValue?: string;
    };

/** A field label without its ", optional" ending (for emails and messages). */
export function bareLabel(label: string): string {
  return label.replace(/,\s*optional$/i, "");
}

export type ContactRoute = {
  /** URL segment: /contact/<slug>. */
  slug: string;
  type: InquiryTypeValue;
  /** Picker label. */
  label: string;
  /** One line under the label. */
  hint: string;
  /** Form heading. */
  title: string;
  /** Page description (search and sharing). */
  description: string;
  messageLabel: string;
  /** Fields between company and message. */
  fields: readonly ContactField[];
  /** Support routes get the support confirmation email. */
  support?: boolean;
};

const URGENCY = ["Low", "Normal", "Urgent"] as const;

export const CONTACT_ROUTES = [
  {
    slug: "project",
    type: "project",
    label: "Start a project",
    hint: "A new product, site, store or campaign",
    title: "Tell us about the project",
    description: "Tell us what you're building. Five short steps, then we reply with clear next steps.",
    messageLabel: "Anything else",
    fields: [],
  },
  {
    slug: "general",
    type: "general",
    label: "General inquiry",
    hint: "Questions, press or anything else",
    title: "Send us a message",
    description: "A question for the studio, press or anything else. We read every message.",
    messageLabel: "Your message",
    fields: [{ name: "subject", label: "Subject, optional", kind: "text", max: 120 }],
  },
  {
    slug: "partnership",
    type: "partnership",
    label: "Business partnership",
    hint: "Agencies, referrals and joint offers",
    title: "Propose a partnership",
    description: "Agencies, referral partners and product companies: tell us what you have in mind.",
    messageLabel: "What do you have in mind?",
    fields: [
      {
        name: "partnershipType",
        label: "Kind of partnership",
        kind: "select",
        options: ["Agency or white-label", "Referral", "Technology or integration", "Co-marketing", "Something else"],
        required: true,
      },
      { name: "companyUrl", label: "Company website, optional", kind: "url", placeholder: "https://" },
    ],
  },
  {
    slug: "consultation",
    type: "consultation",
    label: "Technical consultation",
    hint: "Architecture, reviews and second opinions",
    title: "Book a technical consultation",
    description: "Architecture, code and security reviews, performance and AI: ask for a technical consultation.",
    messageLabel: "What would you like to talk through?",
    fields: [
      {
        name: "topic",
        label: "Topic",
        kind: "select",
        options: ["Architecture or planning", "Code or security review", "Performance and scaling", "AI and automation", "Something else"],
        required: true,
      },
      { name: "stack", label: "Current stack, optional", kind: "text", max: 200, placeholder: "e.g. Next.js, Postgres, Shopify" },
    ],
  },
  {
    slug: "client-support",
    type: "client_support",
    label: "Client support",
    hint: "Invoices, payments, the portal or your account",
    title: "Ask for client support",
    description: "For existing clients: invoices, payments, the client portal or your account.",
    messageLabel: "How can we help?",
    support: true,
    fields: [
      { name: "reference", label: "Reference, optional", kind: "text", max: 80, hint: "An invoice, order or project number, if you have one." },
      { name: "urgency", label: "Urgency", kind: "select", options: URGENCY, required: true, defaultValue: "Normal" },
    ],
  },
  {
    slug: "project-support",
    type: "project_support",
    label: "Existing project support",
    hint: "Help with a live site, store or app",
    title: "Get help with a live project",
    description: "Fixes, changes and care for a site, store or app that is already live.",
    messageLabel: "What is happening?",
    support: true,
    fields: [
      { name: "projectUrl", label: "Website or app address", kind: "url", required: true, placeholder: "https://" },
      { name: "urgency", label: "Urgency", kind: "select", options: URGENCY, required: true, defaultValue: "Normal" },
    ],
  },
] as const satisfies readonly ContactRoute[];

export type ContactSlug = (typeof CONTACT_ROUTES)[number]["slug"];

/** Routes with the short form (everything but the project brief). */
export const SHORT_ROUTES: readonly ContactRoute[] = CONTACT_ROUTES.filter((r) => r.slug !== "project");

/** The public path of a route: the brief stays on /contact itself. */
export function contactHref(slug: string): string {
  return slug === "project" ? "/contact" : `/contact/${slug}`;
}

/** A route by slug, or by its inquiry type (so `?type=client_support` works too). */
export function contactRoute(key: string | null | undefined): ContactRoute | undefined {
  if (!key) return undefined;
  const k = key.trim().toLowerCase();
  return CONTACT_ROUTES.find((r) => r.slug === k || r.type === k);
}

/** The route for a pathname: /contact/<slug> or /contact (project). */
export function routeFromPath(pathname: string | null | undefined): ContactRoute {
  const m = /^\/contact\/([a-z-]+)\/?$/.exec(pathname ?? "");
  return (m && contactRoute(m[1])) || CONTACT_ROUTES[0];
}
