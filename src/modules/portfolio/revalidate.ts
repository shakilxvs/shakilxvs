import "server-only";
import { revalidatePath, updateTag } from "next/cache";
import { PORTFOLIO_TAG, portfolioTag } from "./cache";

/** After a save, publish or moderation: the public page, its OG image and the /team cross-link. */
export function revalidatePortfolio(usernames: (string | null | undefined)[], teamHandle?: string | null) {
  updateTag(PORTFOLIO_TAG);
  for (const u of usernames) {
    if (!u) continue;
    updateTag(portfolioTag(u));
    revalidatePath(`/u/${u}`, "layout");
  }
  if (teamHandle) revalidatePath(`/team/${teamHandle}`);
  revalidatePath("/hub/portfolio");
}
