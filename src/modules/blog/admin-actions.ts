"use server";

import { eq } from "drizzle-orm";
import { posts } from "@/lib/db/schema";
import { slugify } from "@/lib/markdown";
import { CONTENT_TAGS } from "@/modules/content/source";
import { requireAdmin } from "@/modules/admin/context";
import { formObject } from "@/modules/admin/form-data";
import { revalidateContent } from "@/modules/admin/revalidate";
import { fail, isUniqueViolation, ok, zodFail, type ActionState } from "@/modules/admin/state";
import { auditAdmin, changes, isTaken } from "@/modules/admin/write";
import { INTENT_MESSAGES, nextStatus } from "@/modules/admin/publish";
import { postSchema } from "./admin-schema";

/** Create or update an insight. `intent` decides the status (save keeps it). Audited and revalidated. */
export async function savePost(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await requireAdmin("/admin/posts");
  const parsed = postSchema.safeParse(formObject(fd));
  if (!parsed.success) return zodFail(parsed.error);
  const { id, intent, ...v } = parsed.data;

  const before = id ? (await ctx.db.select().from(posts).where(eq(posts.id, id)).limit(1))[0] : undefined;
  if (id && !before) return fail("This insight no longer exists.");

  const finalSlug = v.slug || slugify(v.title);
  if (!finalSlug) return fail("Some fields need a look.", { slug: "Add a slug." });
  if (await isTaken(ctx.db, posts, posts.slug, posts.id, finalSlug, id)) {
    return fail("Some fields need a look.", { slug: `“${finalSlug}” is already used by another insight.` });
  }
  if (v.publishedOn && v.revisedOn && v.revisedOn < v.publishedOn) {
    return fail("Some fields need a look.", { revisedOn: "The revision date is before the publish date." });
  }

  const status = nextStatus(intent, before?.status);
  // A published post always carries a date: the list and the feed sort by it.
  const publishedOn = v.publishedOn ?? (status === "published" ? new Date().toISOString().slice(0, 10) : null);
  const values = { ...v, slug: finalSlug, publishedOn, status, updatedBy: ctx.actorId };
  const publishedAt = status === "published" ? (before?.publishedAt ?? new Date()) : (before?.publishedAt ?? null);

  try {
    let rowId = id;
    if (before && id) {
      await ctx.db.update(posts).set({ ...values, publishedAt }).where(eq(posts.id, id));
    } else {
      const [row] = await ctx.db.insert(posts).values({ ...values, publishedAt }).returning({ id: posts.id });
      rowId = row.id;
    }
    const action = before ? (intent === "save" ? "post.update" : `post.${intent}`) : "post.create";
    await auditAdmin(ctx, action, "post", rowId!, changes(before ?? null, values));
    if (status === "published" || before?.status === "published") revalidateContent(CONTENT_TAGS.posts);
    return ok(INTENT_MESSAGES[intent], before ? { id: rowId } : { id: rowId, redirectTo: `/admin/posts/${rowId}` });
  } catch (err) {
    if (isUniqueViolation(err)) return fail("Some fields need a look.", { slug: `“${finalSlug}” is already used.` });
    throw err;
  }
}
