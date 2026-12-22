import { z } from "zod";
import { EMPLOYMENT_TYPES, JOB_STATUSES, REMOTE_TYPES } from "@/lib/db/schema";
import { checkbox, isoDate, lines, pairs, required, richText, slug, str } from "@/modules/admin/form-data";
import { optionalId } from "@/modules/admin/publish";
import { withSeo } from "@/modules/admin/seo-schema";

/** Job editor buttons. Save keeps the status chosen on the Publish tab. */
export const JOB_INTENTS = ["save", "publish", "close", "archive", "restore"] as const;
export type JobIntent = (typeof JOB_INTENTS)[number];

/** Fields the job editor may set. Anything else in the form is ignored. */
export const jobSchema = withSeo(z.object({
  id: optionalId,
  intent: z.enum(JOB_INTENTS).default("save"),
  status: z.enum(JOB_STATUSES, { error: "Pick a status." }).optional(),
  title: required("a title", 120),
  slug,
  department: z.string().trim().max(40).regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, { error: "Pick a department." }),
  location: str(80),
  remote: z.enum(REMOTE_TYPES, { error: "Pick a work arrangement." }),
  employmentType: z.enum(EMPLOYMENT_TYPES, { error: "Pick an employment type." }),
  summary: str(400),
  description: richText("the description", 20000),
  responsibilities: lines(20, 300),
  requirements: lines(20, 300),
  niceToHave: lines(20, 300),
  offer: lines(20, 300),
  process: pairs(10),
  pay: str(80).transform((s) => s || null),
  postedOn: isoDate,
  validThrough: isoDate,
  sample: checkbox,
}));
