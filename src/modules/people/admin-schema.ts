import { z } from "zod";
import { PEOPLE_STATUSES, PEOPLE_VISIBILITY } from "@/lib/db/schema";
import { checkbox, imageRef, isoDate, lines, pairs, required, slug, str } from "@/modules/admin/form-data";
import { optionalId } from "@/modules/admin/publish";
import { profileExtrasFields } from "./profile-extras";
/** Social links arrive as PairsField rows (title = label, text = link). */
const socials = pairs(12)
  .refine((rows) => rows.every((r) => r.title && /^(https:\/\/|mailto:)\S+$/.test(r.text)), {
    error: "Give each link a label and a full https:// address.",
  })
  .transform((rows) => rows.map((r) => ({ label: r.title, href: r.text })));

/** Fields the team editor may set. Anything else in the form is ignored. */
export const personSchema = z.object({
  id: optionalId,
  name: required("a name", 80),
  handle: slug,
  role: str(80),
  /** A discipline slug from the select (DISCIPLINES, or the saved value if it left the list). */
  discipline: z.string().trim().max(40).regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, { error: "Pick a discipline." }),
  location: str(80),
  bio: str(1200),
  bioIsDraft: checkbox,
  focus: lines(12, 80),
  focusIsDraft: checkbox,
  ...profileExtrasFields,
  photo: imageRef,
  socials,
  isFounder: checkbox,
  sample: checkbox,
  visibility: z.enum(PEOPLE_VISIBILITY, { error: "Pick who can see this profile." }),
  status: z.enum(PEOPLE_STATUSES, { error: "Pick a status." }),
  alumni: checkbox,
  joinedOn: isoDate,
  leftOn: isoDate,
});
