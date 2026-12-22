import { t } from "@/modules/site/strings";
import { CONTACT_ROUTES, type ContactField, type ContactRoute } from "./routes";

/**
 * What visitors read for each contact route, from Admin → Texts (Contact routes). The route data in
 * ./routes stays the source of slugs, field names and stored answers (emails and the inbox keep its
 * wording); this only swaps the words a visitor sees. Server-side: the client gets routes already in
 * their edited wording.
 */

type Copy = Partial<Record<string, string>>;

/** Dropdown answers by their stored value. Anything not listed shows as stored. */
export const CONTACT_OPTION_KEYS: Record<string, string> = {
  "Agency or white-label": "contact.option.partnership.agency",
  Referral: "contact.option.partnership.referral",
  "Technology or integration": "contact.option.partnership.technology",
  "Co-marketing": "contact.option.partnership.co_marketing",
  "Architecture or planning": "contact.option.topic.architecture",
  "Code or security review": "contact.option.topic.review",
  "Performance and scaling": "contact.option.topic.performance",
  "AI and automation": "contact.option.topic.ai",
  "Something else": "contact.option.other",
  Low: "contact.option.urgency.low",
  Normal: "contact.option.urgency.normal",
  Urgent: "contact.option.urgency.urgent",
};

const routeKey = (slug: string, part: string) => `contact.route.${slug}.${part}`;
const fieldKey = (slug: string, name: string, part: string) => `contact.field.${slug}.${name}.${part}`;

function localizeField(slug: string, f: ContactField, s: Copy): ContactField {
  const label = t(s, fieldKey(slug, f.name, "label"));
  const hint = f.hint ? t(s, fieldKey(slug, f.name, "hint")) : undefined;
  if (f.kind === "select") {
    const optionLabels = f.options.map((o) => (CONTACT_OPTION_KEYS[o] ? t(s, CONTACT_OPTION_KEYS[o]) : o));
    return { ...f, label, hint, optionLabels };
  }
  return { ...f, label, hint, placeholder: f.placeholder ? t(s, fieldKey(slug, f.name, "placeholder")) : undefined };
}

/** One route in its edited wording. Slug, type, field names and answer values are unchanged. */
export function localizeRoute(r: ContactRoute, s: Copy): ContactRoute {
  if (r.slug === "project") return { ...r, label: t(s, routeKey(r.slug, "label")) };
  return {
    ...r,
    label: t(s, routeKey(r.slug, "label")),
    hint: t(s, routeKey(r.slug, "hint")),
    title: t(s, routeKey(r.slug, "title")),
    description: t(s, routeKey(r.slug, "description")),
    messageLabel: t(s, routeKey(r.slug, "message")),
    fields: r.fields.map((f) => localizeField(r.slug, f, s)),
  };
}

/** Every route, in order, in its edited wording (for the contact panel). */
export function localizeRoutes(s: Copy): ContactRoute[] {
  return CONTACT_ROUTES.map((r) => localizeRoute(r, s));
}
