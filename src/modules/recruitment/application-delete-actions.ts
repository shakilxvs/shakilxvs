"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { applicationFiles, applications } from "@/lib/db/schema";
import { requireAdmin } from "@/modules/admin/context";
import { fail, type ActionState } from "@/modules/admin/state";
import { auditAdmin } from "@/modules/admin/write";
import { destroyAsset } from "@/modules/media/admin-api";
import { mediaConfig } from "@/modules/media/config";

const refresh = (id: string) => {
  revalidatePath("/admin/applications");
  revalidatePath(`/admin/applications/${id}`);
};

/** Brings an archived application back into the pipeline, at the stage it had. */
export async function restoreApplication(id: string): Promise<ActionState> {
  const ctx = await requireAdmin("/admin/applications");
  if (!z.uuid().safeParse(id).success) return fail("This application no longer exists.");
  const [row] = await ctx.db.update(applications).set({ archivedAt: null }).where(eq(applications.id, id)).returning({ id: applications.id });
  if (!row) return fail("This application no longer exists.");
  await auditAdmin(ctx, "application.restore", "application", id);
  refresh(id);
  // The page swaps the Restore button for Archive, so the message comes from the page itself.
  redirect(`/admin/applications/${id}?restored=1`);
}

/**
 * Deletes an archived application for good: answers, notes, history and its uploaded files
 * (CVs, portfolios) in Cloudinary. If storage can't confirm the files are gone, nothing is deleted.
 */
export async function deleteApplication(id: string): Promise<ActionState> {
  const ctx = await requireAdmin("/admin/applications");
  if (!z.uuid().safeParse(id).success) return fail("This application no longer exists.");
  const [app] = await ctx.db.select({ id: applications.id, ref: applications.ref, archivedAt: applications.archivedAt }).from(applications).where(eq(applications.id, id)).limit(1);
  if (!app) redirect("/admin/applications?archived=1&deleted=1");
  if (!app.archivedAt) return fail("Archive this application first, then delete it.");
  const files = await ctx.db.select({ publicId: applicationFiles.publicId, resourceType: applicationFiles.resourceType }).from(applicationFiles).where(eq(applicationFiles.applicationId, id));
  if (files.length) {
    const cfg = mediaConfig();
    if (!cfg.apiKey || !cfg.apiSecret) return fail("Its files can't be removed from storage here (Cloudinary isn't set up), so it was kept.");
    for (const f of files) {
      const gone = await destroyAsset({ cloud: cfg.cloud, apiKey: cfg.apiKey, apiSecret: cfg.apiSecret, folder: cfg.folder }, f);
      if (!gone) return fail("Couldn't remove its files from storage just now, so it was kept. Try again in a minute.");
    }
  }
  await ctx.db.delete(applications).where(eq(applications.id, id));
  await auditAdmin(ctx, "application.delete", "application", id, { ref: app.ref, files: files.length });
  refresh(id);
  redirect("/admin/applications?archived=1&deleted=1");
}
