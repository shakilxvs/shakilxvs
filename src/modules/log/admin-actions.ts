"use server";

import { eq } from "drizzle-orm";
import { logPosts } from "@/lib/db/schema";
import { slugify } from "@/lib/markdown";
import { CONTENT_TAGS } from "@/modules/content/source";
import { requireAdmin } from "@/modules/admin/context";
import { formObject } from "@/modules/admin/form-data";
import { revalidateContent } from "@/modules/admin/revalidate";
import { fail, isUniqueViolation, ok, zodFail, type ActionState } from "@/modules/admin/state";
import { auditAdmin, changes, isTaken } from "@/modules/admin/write";
import { INTENT_MESSAGES, nextStatus } from "@/modules/admin/publish";
import { logSchema } from "./admin-schema";

const shortId = () => crypto.randomUUID().replace(/-/g, "").slice(0, 8);

/** Create or update a LogBook post. `intent` decides the status (save keeps it). Audited and revalidated. */
export async function saveLogPost(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await requireAdmin("/admin/log");
  const parsed = logSchema.safeParse(formObject(fd));
  if (!parsed.success) return zodFail(parsed.error);
  const { id, intent, ...v } = parsed.data;

  const before = id ? (await ctx.db.select().from(logPosts).where(eq(logPosts.id, id)).limit(1))[0] : undefined;
  if (id && !before) return fail("This post no longer exists.");

  // Only the fields that belong to the type are kept.
  const media = v.type === "photo" || v.type === "video" ? v.media : null;
  const src = v.type === "video" || v.type === "audio" ? v.src : null;
  const duration = v.type === "video" || v.type === "audio" ? v.duration : null;

  const status = nextStatus(intent, before?.status);
  if (status === "published") {
    const errs: Record<string, string> = {};
    if (v.type === "photo" && !media) errs.media = "A photo post needs a photo.";
    if ((v.type === "video" || v.type === "audio") && !src) errs.src = "Add the file link.";
    if (v.type === "text" && !v.caption) errs.caption = "A note needs some text.";
    if (!v.title && !v.caption) errs.title = "Add a title or a caption.";
    if (Object.keys(errs).length) return fail("Some fields need a look before publishing.", errs);
  }

  let finalSlug = v.slug;
  if (finalSlug) {
    if (await isTaken(ctx.db, logPosts, logPosts.slug, logPosts.id, finalSlug, id)) {
      return fail("Some fields need a look.", { slug: `“${finalSlug}” is already used by another post.` });
    }
  } else {
    const base = slugify(v.title || v.caption.split(/\s+/).slice(0, 8).join(" ")).slice(0, 60).replace(/-+$/, "");
    finalSlug = base || `log-${shortId()}`;
    if (await isTaken(ctx.db, logPosts, logPosts.slug, logPosts.id, finalSlug, id)) finalSlug = `${finalSlug}-${shortId()}`;
  }

  const postedAt = v.postedAt ?? before?.postedAt ?? new Date();
  const values = { ...v, slug: finalSlug, postedAt, media, src, duration, status, updatedBy: ctx.actorId };
  const publishedAt = status === "published" ? (before?.publishedAt ?? new Date()) : (before?.publishedAt ?? null);

  try {
    let rowId = id;
    if (before && id) {
      await ctx.db.update(logPosts).set({ ...values, publishedAt }).where(eq(logPosts.id, id));
    } else {
      const [row] = await ctx.db.insert(logPosts).values({ ...values, publishedAt }).returning({ id: logPosts.id });
      rowId = row.id;
    }
    const action = before ? (intent === "save" ? "log.update" : `log.${intent}`) : "log.create";
    await auditAdmin(ctx, action, "log", rowId!, changes(before ?? null, values));
    if (status === "published" || before?.status === "published") revalidateContent(CONTENT_TAGS.log);
    return ok(INTENT_MESSAGES[intent], before ? { id: rowId } : { id: rowId, redirectTo: `/admin/log/${rowId}` });
  } catch (err) {
    if (isUniqueViolation(err)) return fail("Some fields need a look.", { slug: `“${finalSlug}” is already used.` });
    throw err;
  }
}
