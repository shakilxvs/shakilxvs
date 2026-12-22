import { z } from "zod";
import { checkbox, imageRef, required } from "@/modules/admin/form-data";
import { optionalId } from "@/modules/admin/publish";

/** A "Worked with" mark. href: a case study path (/work/<slug>), a full https:// link, or empty. */
export const logoSchema = z.object({
  id: optionalId,
  name: required("Add the client name.", 80),
  href: z
    .string()
    .trim()
    .max(300)
    .refine((s) => s === "" || /^\/work\/[a-z0-9-]+$/.test(s) || /^https:\/\/\S+$/.test(s), {
      error: "Use /work/<slug> or a full https:// link.",
    }),
  logo: imageRef,
  visible: checkbox,
});

export const TESTIMONIAL_ACTIONS = ["publish", "unpublish", "archive", "feature", "unfeature"] as const;
