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

/**
 * What the owner can do to one testimonial. publish/unpublish: on or off the site; archive and
 * restore (restored = hidden, ready to publish again); approve/decline: a client's words sent in
 * through the request link (approve publishes them, decline archives them).
 */
export const TESTIMONIAL_ACTIONS = ["publish", "unpublish", "archive", "restore", "feature", "unfeature", "approve", "decline"] as const;
export type TestimonialAction = (typeof TESTIMONIAL_ACTIONS)[number];
