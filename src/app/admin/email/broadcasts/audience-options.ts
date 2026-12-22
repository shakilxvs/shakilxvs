import "server-only";
import { env } from "@/env";
import type { Db } from "@/lib/db/client";
import { AUDIENCE_KEYS, AUDIENCES } from "@/modules/email/audiences";
import { previewAudience } from "@/modules/email/broadcasts";
import type { AudienceOption } from "../forms";

/** Each audience with how many opted-in, unsuppressed people it reaches right now. */
export async function audienceOptions(db: Db): Promise<AudienceOption[]> {
  const key = env().authSecret;
  const counts = await Promise.all(AUDIENCE_KEYS.map((k) => previewAudience(db, [k], key)));
  return AUDIENCE_KEYS.map((k, i) => ({ key: k, label: AUDIENCES[k].label, hint: AUDIENCES[k].hint, count: counts[i]!.total }));
}
