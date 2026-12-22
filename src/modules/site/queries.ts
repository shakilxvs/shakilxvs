import "server-only";
import { draftMode } from "next/headers";
import type { PageSnapshot } from "@/lib/db/schema";
import { getDb } from "@/lib/db";
import { CONTENT_TAGS, contentFromDb, readContent } from "@/modules/content/source";
import { dbGetPageBySlug, dbGetPublished, dbListLiveCustomPages } from "./pages-repo";
import { seedPage } from "./seed-pages";

/** The live snapshot of a page (cached under the pages tag), the seed for built-in pages, or null. */
export function getPublishedPage(slug: string): Promise<PageSnapshot | null> {
  return readContent({
    tag: CONTENT_TAGS.pages,
    key: ["page", slug],
    db: async (db) => {
      const live = await dbGetPublished(db, slug);
      return live === undefined ? seedPage(slug) : live;
    },
    seed: () => seedPage(slug),
  });
}

/** Live custom pages (sitemap, static params). Empty without a database. */
export function listLiveCustomPages() {
  return readContent({ tag: CONTENT_TAGS.pages, key: ["custom-live"], db: dbListLiveCustomPages, seed: () => [] });
}

/**
 * True only inside Next draft mode *and* for a signed-in admin. Draft mode's cookie is already
 * unguessable; the session check means a leaked cookie still shows nothing unpublished.
 * Outside draft mode this reads no headers, so pages stay static.
 */
export async function isAdminPreview(): Promise<boolean> {
  if (!(await draftMode()).isEnabled) return false;
  const { getSession } = await import("@/lib/auth/guard");
  const { getUserRoles } = await import("@/lib/auth/queries");
  const { evaluateAccess } = await import("@/lib/auth/roles");
  const { env } = await import("@/env");
  const session = await getSession().catch(() => null);
  if (!session) return false;
  const roles = await getUserRoles(getDb(), session.user.id).catch(() => []);
  return evaluateAccess({ required: "admin", user: session.user, session: session.session, roles, adminEmails: env().ADMIN_EMAILS }).ok;
}

/** What a public page renders: the draft for an admin in preview, else the live snapshot. */
export async function loadPageForRender(slug: string): Promise<{ page: PageSnapshot | null; draft: boolean }> {
  if (contentFromDb() && (await isAdminPreview())) {
    const p = await dbGetPageBySlug(getDb(), slug);
    if (p) return { page: p.draft, draft: true };
  }
  return { page: await getPublishedPage(slug), draft: false };
}
