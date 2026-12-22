import { z } from "zod";
import { INQUIRY_STATUSES } from "@/lib/db/schema";
import { required } from "@/modules/admin/form-data";

/** Forms on /admin/inquiries/[id]. Anything else in the form is ignored. */
export const inquiryStatusSchema = z.object({
  id: z.uuid({ error: "This inquiry no longer exists." }),
  status: z.enum(INQUIRY_STATUSES, { error: "Pick a status." }),
});

export const inquiryArchiveSchema = z.object({
  id: z.uuid({ error: "This inquiry no longer exists." }),
  archive: z.enum(["archive", "unarchive"]),
});

export const inquiryNoteSchema = z.object({
  id: z.uuid({ error: "This inquiry no longer exists." }),
  body: required("a note", 4000),
});
