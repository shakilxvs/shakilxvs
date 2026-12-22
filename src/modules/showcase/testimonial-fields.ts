import { z } from "zod";
import { parseProps, type Field, type ImageValue } from "@/modules/site/fields";
import { t } from "@/modules/site/strings";

/**
 * One testimonial as the owner edits it (site editor → Testimonials, /admin/testimonials).
 * The same Field spec drives the form and the server's validation. Pure module.
 */
export const RATING_OPTIONS = [
  { value: "", label: "No rating" },
  { value: "5", label: "5 of 5" },
  { value: "4", label: "4 of 5" },
  { value: "3", label: "3 of 5" },
  { value: "2", label: "2 of 5" },
  { value: "1", label: "1 of 5" },
] as const;

export const TESTIMONIAL_FIELDS: Field[] = [
  {
    key: "quote",
    label: "Their words",
    kind: "textarea",
    max: 1200,
    rows: 5,
    hint: "Exactly as the client wrote them. Change the words only with their agreement.",
  },
  { key: "name", label: "Name", kind: "text", max: 80, required: true },
  { key: "role", label: "Role", kind: "text", max: 120, placeholder: "Head of operations" },
  { key: "company", label: "Company", kind: "text", max: 120 },
  { key: "photo", label: "Photo", kind: "image", hint: "Optional. Shown small and round, cut around the focus point." },
  { key: "logo", label: "Company logo", kind: "image", hint: "Optional. Shown beside the name in the large layout." },
  { key: "rating", label: "Rating", kind: "select", options: RATING_OPTIONS },
  {
    key: "sourceUrl",
    label: "Link to the original",
    kind: "url",
    hint: "Where visitors can check it: a LinkedIn recommendation, Clutch or Google review. Optional.",
  },
  { key: "project", label: "What we did for them", kind: "text", max: 160, hint: "For you; shown only when there is no role or company." },
  { key: "country", label: "Country", kind: "text", max: 60 },
];

export type TestimonialForm = {
  quote: string;
  name: string;
  role: string;
  company: string;
  photo: ImageValue;
  logo: ImageValue;
  rating: string;
  sourceUrl: string;
  project: string;
  country: string;
};

export const EMPTY_TESTIMONIAL: TestimonialForm = {
  quote: "",
  name: "",
  role: "",
  company: "",
  photo: null,
  logo: null,
  rating: "",
  sourceUrl: "",
  project: "",
  country: "",
};

/** The columns a valid form writes. */
export type TestimonialValues = Omit<TestimonialForm, "rating"> & { rating: number | null };

export function parseTestimonial(input: unknown): { ok: true; value: TestimonialValues } | { ok: false; errors: { path: string; message: string }[] } {
  const r = parseProps<TestimonialForm>(TESTIMONIAL_FIELDS, EMPTY_TESTIMONIAL, input);
  if (!r.ok) return r;
  if (!r.value.quote.trim()) return { ok: false, errors: [{ path: "quote", message: "Add the client's words." }] };
  const { rating, ...rest } = r.value;
  return { ok: true, value: { ...rest, rating: rating ? Number(rating) : null } };
}

/** What a client sends through the request link, messages from `s` (Admin → Texts). No uploads: the owner adds a photo after. */
export function makeRequestSchema(s: Partial<Record<string, string>> = {}) {
  return z.object({
    name: z.string().trim().min(1, { error: t(s, "testimonial_request.err.name") }).max(80),
    email: z.email({ error: t(s, "testimonial_request.err.email") }).max(200),
    role: z.string().trim().max(120).default(""),
    company: z.string().trim().max(120).default(""),
    quote: z.string().trim().min(20, { error: t(s, "testimonial_request.err.quote") }).max(1200),
    rating: z
      .string()
      .default("")
      .refine((v) => v === "" || /^[1-5]$/.test(v), { error: t(s, "testimonial_request.err.rating") }),
    consent: z.literal("on", { error: t(s, "testimonial_request.err.consent") }),
  });
}

/** The request schema with the default messages. */
export const requestSchema = makeRequestSchema();

export type RequestInput = z.infer<typeof requestSchema>;

/** The private link's secret: 24 url-safe characters. */
export const LINK_TOKEN_RE = /^[A-Za-z0-9_-]{24}$/;
