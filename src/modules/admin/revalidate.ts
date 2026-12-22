import "server-only";
import { revalidatePath, updateTag } from "next/cache";
import type { ContentTag } from "@/modules/content/source";

/**
 * After a publish or edit: expire the cached DB reads (read-your-writes inside the action)
 * and every static public page, which regenerate on their next request (on-demand ISR).
 * The site is small, so a full sweep is simpler and safer than tracking which pages show what.
 */
export function revalidateContent(...tags: ContentTag[]) {
  for (const tag of tags) updateTag(tag);
  revalidatePath("/", "layout");
}
