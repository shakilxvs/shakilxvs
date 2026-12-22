"use server";

import { CONTENT_TAGS } from "@/modules/content/source";
import { requireAdmin } from "@/modules/admin/context";
import { revalidateContent } from "@/modules/admin/revalidate";
import { ok, type ActionState } from "@/modules/admin/state";
import { auditAdmin } from "@/modules/admin/write";
import { removeAllSamples } from "./remove";

/** Dashboard "Remove all samples": archives or hides every sample row, audited with the counts. */
export async function removeAllSamplesAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  void fd;
  const ctx = await requireAdmin("/admin");
  const removed = await removeAllSamples(ctx.db, ctx.actorId);
  await auditAdmin(ctx, "samples.remove_all", "samples", "all", removed);
  revalidateContent(CONTENT_TAGS.log, CONTENT_TAGS.jobs, CONTENT_TAGS.people, CONTENT_TAGS.shop);
  const total = Object.values(removed).reduce((a, b) => a + b, 0);
  return ok(total ? `Removed ${total} sample ${total === 1 ? "item" : "items"} from the site. Nothing was deleted.` : "There were no samples left.");
}
