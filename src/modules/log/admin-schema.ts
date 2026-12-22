import { z } from "zod";
import { checkbox, httpUrl, imageRef, str, tags } from "@/modules/admin/form-data";
import { intentField, optionalId } from "@/modules/admin/publish";
import { LOG_MEDIA_TYPES } from "@/lib/db/schema";

/**
 * Public post id (/log/<id>). Case is kept: ported posts use their legacy Firestore ids.
 * Empty means "make one from the title".
 */
export const logId = z
  .string()
  .trim()
  .max(80)
  .refine((s) => s === "" || /^[A-Za-z0-9]+(-[A-Za-z0-9]+)*$/.test(s), { error: "Use letters, numbers and dashes." });

/** "yyyy-mm-ddThh:mm" from a datetime-local input, in Dhaka time (UTC+6). Empty = now. */
export const dhakaDateTime = z
  .string()
  .trim()
  .default("")
  .refine((s) => s === "" || (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(s) && !Number.isNaN(Date.parse(`${s}:00+06:00`))), {
    error: "Use a date and time.",
  })
  .transform((s) => (s ? new Date(`${s}:00+06:00`) : null));

/** Fields the LogBook editor may set. Anything else in the form is ignored. */
export const logSchema = z.object({
  id: optionalId,
  intent: intentField,
  slug: logId,
  type: z.enum(LOG_MEDIA_TYPES, { error: "Pick a type." }),
  title: str(140),
  caption: str(4000),
  postedAt: dhakaDateTime,
  place: str(120).transform((s) => s || null),
  media: imageRef,
  src: httpUrl,
  duration: z
    .string()
    .trim()
    .max(10)
    .refine((s) => s === "" || /^\d{1,2}(:\d{2}){1,2}$/.test(s), { error: "Use minutes and seconds, like 0:42." })
    .transform((s) => s || null),
  tags: tags(12),
  featured: checkbox,
  sample: checkbox,
});
