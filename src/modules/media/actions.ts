"use server";

import { desc, eq, ilike, or } from "drizzle-orm";
import { z } from "zod";
import { media } from "@/lib/db/schema";
import { requireAdmin } from "@/modules/admin/context";
import { auditAdmin } from "@/modules/admin/write";
import { parseCloudinaryUrl } from "./cloudinary";
import { mediaConfig } from "./config";

export type MediaItem = {
  id: string;
  kind: "image" | "video" | "audio" | "raw";
  path: string;
  url: string;
  alt: string;
  width: number | null;
  height: number | null;
  createdAt: string;
};

const toItem = (r: typeof media.$inferSelect): MediaItem => ({
  id: r.id,
  kind: r.kind,
  path: r.path,
  url: r.url,
  alt: r.alt,
  width: r.width,
  height: r.height,
  createdAt: r.createdAt.toISOString(),
});

/** Library listing for the picker and the media page (public files only, newest first). */
export async function listMedia(query = "", limit = 60): Promise<{ items: MediaItem[]; uploads: boolean; cloud: string }> {
  const { db } = await requireAdmin();
  const q = String(query).trim().slice(0, 80);
  const like = `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
  const rows = await db
    .select()
    .from(media)
    .where(q ? or(ilike(media.alt, like), ilike(media.path, like)) : eq(media.private, false))
    .orderBy(desc(media.createdAt))
    .limit(Math.min(200, Math.max(1, limit)));
  const cfg = mediaConfig();
  return { items: rows.filter((r) => !r.private).map(toItem), uploads: cfg.uploads, cloud: cfg.cloud };
}

const uploadResult = z.object({
  public_id: z.string().min(1).max(300),
  version: z.coerce.number().int().positive(),
  format: z.string().regex(/^[a-z0-9]{2,5}$/i).optional(),
  resource_type: z.enum(["image", "video", "raw"]),
  width: z.coerce.number().int().positive().optional(),
  height: z.coerce.number().int().positive().optional(),
  bytes: z.coerce.number().int().nonnegative().optional(),
  secure_url: z.url(),
  alt: z.string().trim().max(300).default(""),
});

/** Saves a finished signed upload (the browser posts Cloudinary's response here). */
export async function registerUpload(input: unknown): Promise<{ ok: true; item: MediaItem } | { ok: false; message: string }> {
  const ctx = await requireAdmin();
  const parsed = uploadResult.safeParse(input);
  if (!parsed.success) return { ok: false, message: "The upload response was not understood." };
  const r = parsed.data;
  const cfg = mediaConfig();
  const asset = parseCloudinaryUrl(r.secure_url, cfg.cloud);
  if (!asset) return { ok: false, message: "That file is not in this site's Cloudinary account." };
  const kind = r.resource_type === "video" && /^(mp3|wav|m4a|ogg|aac)$/i.test(r.format ?? "") ? "audio" : r.resource_type;
  const [row] = await ctx.db
    .insert(media)
    .values({
      kind,
      publicId: r.public_id,
      path: asset.path,
      url: asset.url,
      alt: r.alt,
      width: r.width ?? null,
      height: r.height ?? null,
      bytes: r.bytes ?? null,
      format: r.format ?? null,
      createdBy: ctx.actorId,
    })
    // Alt text is usually written after the upload: an empty one must not wipe a saved one.
    .onConflictDoUpdate({ target: media.path, set: r.alt ? { alt: r.alt, updatedAt: new Date() } : { updatedAt: new Date() } })
    .returning();
  await auditAdmin(ctx, "media.upload", "media", row.id, { path: row.path, kind });
  return { ok: true, item: toItem(row) };
}

const pasted = z.object({
  url: z.string().trim().min(1).max(600),
  alt: z.string().trim().max(300).default(""),
  width: z.coerce.number().int().positive().max(20000).optional(),
  height: z.coerce.number().int().positive().max(20000).optional(),
});

/** Adds a pasted Cloudinary URL (or `v123/folder/x.jpg` path) from this site's cloud. */
export async function addMediaByUrl(input: unknown): Promise<{ ok: true; item: MediaItem } | { ok: false; message: string }> {
  const ctx = await requireAdmin();
  const parsed = pasted.safeParse(input);
  if (!parsed.success) return { ok: false, message: "Paste a Cloudinary link." };
  const cfg = mediaConfig();
  const asset = parseCloudinaryUrl(parsed.data.url, cfg.cloud);
  if (!asset) return { ok: false, message: `Use a https://res.cloudinary.com/${cfg.cloud}/… link from this site's account.` };
  const [row] = await ctx.db
    .insert(media)
    .values({
      kind: asset.kind,
      path: asset.path,
      url: asset.url,
      alt: parsed.data.alt,
      width: parsed.data.width ?? null,
      height: parsed.data.height ?? null,
      createdBy: ctx.actorId,
    })
    .onConflictDoUpdate({
      target: media.path,
      set: {
        ...(parsed.data.alt ? { alt: parsed.data.alt } : {}),
        width: parsed.data.width ?? null,
        height: parsed.data.height ?? null,
        updatedAt: new Date(),
      },
    })
    .returning();
  await auditAdmin(ctx, "media.add_url", "media", row.id, { path: row.path });
  return { ok: true, item: toItem(row) };
}

const altInput = z.object({
  id: z.uuid(),
  alt: z.string().trim().max(300, "Alt text can be up to 300 characters."),
});

/** Updates one file's alt text (saved inline in the picker and on the media page). Admin only, audited. */
export async function updateMediaAlt(id: string, alt: string): Promise<{ ok: true; alt: string } | { ok: false; message: string }> {
  const ctx = await requireAdmin();
  const parsed = altInput.safeParse({ id, alt });
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? "That alt text could not be saved." };
  const [row] = await ctx.db
    .update(media)
    .set({ alt: parsed.data.alt })
    .where(eq(media.id, parsed.data.id))
    .returning({ id: media.id, alt: media.alt });
  if (!row) return { ok: false, message: "That file is no longer in the library." };
  await auditAdmin(ctx, "media.update", "media", row.id, { alt: row.alt });
  return { ok: true, alt: row.alt };
}

/**
 * Removes a file from the library. The Cloudinary asset itself is kept (pages that already
 * use it keep working); delete it in Cloudinary if it is no longer needed anywhere.
 */
export async function removeMedia(id: string): Promise<{ ok: boolean }> {
  const ctx = await requireAdmin();
  const parsed = z.uuid().safeParse(id);
  if (!parsed.success) return { ok: false };
  const [row] = await ctx.db.delete(media).where(eq(media.id, parsed.data)).returning({ path: media.path });
  if (row) await auditAdmin(ctx, "media.remove", "media", parsed.data, { path: row.path });
  return { ok: Boolean(row) };
}
