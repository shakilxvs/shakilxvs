import { z } from "zod";
import { t } from "@/modules/site/strings";

/**
 * What a client sends with a review (the personal link and the portal share one form). Messages
 * come from Admin → Texts (Review page). Pure module.
 */
export function makeReviewSchema(s: Partial<Record<string, string>> = {}) {
  return z.object({
    rating: z
      .string()
      .default("")
      .refine((v) => /^[1-5]$/.test(v), { error: t(s, "review.err.rating") })
      .transform(Number),
    quote: z.string().trim().min(20, { error: t(s, "review.err.quote") }).max(1200, { error: t(s, "review.err.quote") }),
    name: z.string().trim().min(1, { error: t(s, "review.err.name") }).max(80),
    role: z.string().trim().max(120).default(""),
    company: z.string().trim().max(120).default(""),
    /** The "show publicly" box: unticked sends private feedback. */
    consent: z
      .string()
      .default("")
      .transform((v) => v === "on"),
    /** "" (no photo) or the JSON of a signed Cloudinary upload (photo.ts checks it). */
    photo: z.string().max(4000).default(""),
  });
}

export type ReviewInput = z.output<ReturnType<typeof makeReviewSchema>>;

/** The form's fields from FormData, for the schema. */
export function reviewFormObject(fd: FormData) {
  const g = (k: string) => String(fd.get(k) ?? "");
  return { rating: g("rating"), quote: g("quote"), name: g("name"), role: g("role"), company: g("company"), consent: g("consent"), photo: g("photo") };
}
