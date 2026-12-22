import { z } from "zod";
import { t } from "@/modules/site/strings";
import { localizeRoute } from "./route-copy";
import { SHORT_ROUTES, bareLabel, type ContactField, type ContactRoute } from "./routes";

/**
 * Server-side schemas for the short contact forms (every route but the project brief). One schema
 * per route: the shared fields plus that route's own. Messages and field labels come from
 * Admin → Texts (`s`); without it, the defaults (today's wording).
 */

type Copy = Partial<Record<string, string>>;

/**
 * A web address typed by a person: "example.com" becomes "https://example.com". Only http(s)
 * with a dotted host passes; anything else returns null.
 */
export function normalizeUrl(raw: string): string | null {
  const v = raw.trim();
  if (!v) return null;
  const withScheme = /^[a-z][a-z0-9+.-]*:/i.test(v) ? v : `https://${v}`;
  let u: URL;
  try {
    u = new URL(withScheme);
  } catch {
    return null;
  }
  if (u.protocol !== "https:" && u.protocol !== "http:") return null;
  if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/i.test(u.hostname) || u.username || u.password) return null;
  return u.toString().length <= 400 ? u.toString() : null;
}

function fieldSchema(f: ContactField, s: Copy): z.ZodType<string> {
  const field = bareLabel(f.label);
  if (f.kind === "text") {
    const str = z.string().trim().max(f.max, { error: t(s, "contact.form.err.too_long", { field, max: f.max }) });
    return f.required ? str.min(1, { error: t(s, "contact.form.err.required", { field: field.toLowerCase() }) }) : str;
  }
  if (f.kind === "url") {
    return z
      .string()
      .trim()
      .refine((v) => (v ? normalizeUrl(v) !== null : !f.required), { error: t(s, "contact.form.err.url") })
      .transform((v) => (v ? (normalizeUrl(v) ?? "") : ""));
  }
  const allowed = f.required ? f.options : ["", ...f.options];
  return z.string().refine((v) => (allowed as readonly string[]).includes(v), { error: t(s, "contact.form.err.pick") });
}

/** The schema for one short route, its messages and labels from `s` (Admin → Texts). */
export function makeContactSchemaFor(route: ContactRoute, s: Copy = {}) {
  const r = localizeRoute(route, s);
  const extras = Object.fromEntries(r.fields.map((f) => [f.name, fieldSchema(f, s)])) as Record<string, z.ZodType<string>>;
  return z.object({
    name: z.string().trim().min(1, { error: t(s, "form.contact.err.name") }).max(120),
    email: z.email({ error: t(s, "form.contact.err.email") }).max(200),
    company: z.string().trim().max(160).optional().default(""),
    message: z
      .string()
      .trim()
      .min(1, { error: t(s, "contact.form.err.message") })
      .max(4000, { error: t(s, "form.contact.err.message_long") }),
    consent: z.literal("on", { error: t(s, "form.contact.err.consent") }),
    ...extras,
  });
}

/** The schema for one short route with the default messages. */
export function contactSchemaFor(route: ContactRoute) {
  return makeContactSchemaFor(route);
}

export type ContactSubmission = {
  route: ContactRoute;
  name: string;
  email: string;
  company: string;
  message: string;
  consent: "on";
  /** The route's own fields, by name (empty strings for skipped optional ones). */
  extras: Record<string, string>;
};

const shortRoute = (slug: unknown) => SHORT_ROUTES.find((r) => r.slug === slug);

/** Reads a short contact form: `route` picks the route, then its fields. */
export function contactFromFormData(fd: FormData): { route: string; values: Record<string, string> } {
  const route = String(fd.get("route") ?? "");
  const r = shortRoute(route);
  const keys = ["name", "email", "company", "message", "consent", ...(r?.fields.map((f) => f.name) ?? [])];
  const values = Object.fromEntries(keys.map((k) => [k, String(fd.get(k) ?? "")])) as Record<string, string>;
  values.email = values.email.trim();
  return { route, values };
}

export type ContactParse =
  | { ok: true; data: ContactSubmission }
  | { ok: false; unknownRoute: true }
  | { ok: false; unknownRoute?: false; error: z.ZodError };

/** Validates a short contact form for its route; messages from `s` (Admin → Texts). The project brief has its own schema. */
export function parseContact(route: string, values: Record<string, unknown>, s: Copy = {}): ContactParse {
  const r = shortRoute(route);
  if (!r) return { ok: false, unknownRoute: true };
  const parsed = makeContactSchemaFor(r, s).safeParse(values);
  if (!parsed.success) return { ok: false, error: parsed.error };
  const { name, email, company, message, consent, ...rest } = parsed.data as Record<string, string>;
  const extras = Object.fromEntries(r.fields.map((f) => [f.name, rest[f.name] ?? ""]));
  return { ok: true, data: { route: r, name, email, company, message, consent: consent as "on", extras } };
}
