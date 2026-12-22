import { z } from "zod";
import { SHORT_ROUTES, bareLabel, type ContactField, type ContactRoute } from "./routes";

/**
 * Server-side schemas for the short contact forms (every route but the project brief). One schema
 * per route: the shared fields plus that route's own.
 */

const MSG = {
  name: "Add your name.",
  email: "Add a valid email so we can reply.",
  message: "Tell us a little about what you need.",
  messageLong: "Keep the message under 4,000 characters.",
  consent: "Please agree to the privacy notice.",
  url: "Use a full web address, like https://example.com.",
  pick: "Pick one of the options.",
} as const;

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

function fieldSchema(f: ContactField): z.ZodType<string> {
  if (f.kind === "text") {
    const s = z.string().trim().max(f.max, { error: `Keep “${bareLabel(f.label)}” under ${f.max} characters.` });
    return f.required ? s.min(1, { error: `Add ${bareLabel(f.label).toLowerCase()}.` }) : s;
  }
  if (f.kind === "url") {
    return z
      .string()
      .trim()
      .refine((v) => (v ? normalizeUrl(v) !== null : !f.required), { error: MSG.url })
      .transform((v) => (v ? (normalizeUrl(v) ?? "") : ""));
  }
  const allowed = f.required ? f.options : ["", ...f.options];
  return z.string().refine((v) => (allowed as readonly string[]).includes(v), { error: MSG.pick });
}

const base = {
  name: z.string().trim().min(1, { error: MSG.name }).max(120),
  email: z.email({ error: MSG.email }).max(200),
  company: z.string().trim().max(160).optional().default(""),
  message: z.string().trim().min(1, { error: MSG.message }).max(4000, { error: MSG.messageLong }),
  consent: z.literal("on", { error: MSG.consent }),
};

/** The schema for one short route. */
export function contactSchemaFor(route: ContactRoute) {
  const extras = Object.fromEntries(route.fields.map((f) => [f.name, fieldSchema(f)])) as Record<string, z.ZodType<string>>;
  return z.object({ ...base, ...extras });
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

/** Validates a short contact form for its route. The project brief has its own schema. */
export function parseContact(route: string, values: Record<string, unknown>): ContactParse {
  const r = shortRoute(route);
  if (!r) return { ok: false, unknownRoute: true };
  const parsed = contactSchemaFor(r).safeParse(values);
  if (!parsed.success) return { ok: false, error: parsed.error };
  const { name, email, company, message, consent, ...rest } = parsed.data as Record<string, string>;
  const extras = Object.fromEntries(r.fields.map((f) => [f.name, rest[f.name] ?? ""]));
  return { ok: true, data: { route: r, name, email, company, message, consent: consent as "on", extras } };
}
