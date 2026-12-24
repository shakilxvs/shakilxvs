"use server";

import { and, asc, count, eq, gt, inArray } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { contacts } from "@/lib/db/schema";
import { requireAdmin } from "@/modules/admin/context";
import { formObject } from "@/modules/admin/form-data";
import { fail, ok, zodFail, type ActionState } from "@/modules/admin/state";
import { auditAdmin } from "@/modules/admin/write";
import { adminExportContacts } from "./admin";
import { bulkSchema, contactIdsSchema, contactUpdateSchema, importRowsSchema, klaviyoBatchSchema, previewEmailsSchema } from "./admin-schema";
import { contactsCsv } from "./csv";
import { cleanName, cleanPhone, isValidEmail, normalizeEmail } from "./rules";
import { KLAVIYO_SYNC_ALL_PER_SECOND, klaviyoConfig, pushKlaviyoProfiles, queueKlaviyoSync } from "./klaviyo";
import { countExisting, forKlaviyo, importContacts, klaviyoCols, type ImportResult } from "./store";

/**
 * /admin/contacts actions. Each one checks the admin (requireAdmin), validates with Zod and writes
 * one audit row. Audit rows hold ids, field names and counts only: never an address or a name.
 * Every Klaviyo sync goes through forKlaviyo, so a held contact (Admin only) is never queued.
 */

const GONE = "This contact no longer exists.";

/**
 * Saves name, phone, type, notes and the Klaviyo hold. Picking the type by hand locks it against
 * automatic changes. Turning the hold off syncs the contact now; turning it on sends nothing.
 */
export async function updateContact(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await requireAdmin("/admin/contacts");
  const parsed = contactUpdateSchema.safeParse(formObject(fd));
  if (!parsed.success) return zodFail(parsed.error);
  const v = parsed.data;
  const [before] = await ctx.db.select().from(contacts).where(eq(contacts.id, v.id)).limit(1);
  if (!before) return fail(GONE);
  const next = { name: cleanName(v.name), phone: cleanPhone(v.phone), type: v.type, notes: v.notes, klaviyoHold: v.klaviyoHold };
  const fields = (Object.keys(next) as (keyof typeof next)[]).filter((k) => before[k] !== next[k]);
  if (!fields.length) return ok("No change.");
  const typeChanged = fields.includes("type");
  const [saved] = await ctx.db
    .update(contacts)
    .set({ ...next, ...(typeChanged ? { typeLockedByOwner: true } : {}), updatedAt: new Date() })
    .where(eq(contacts.id, v.id))
    .returning(klaviyoCols);
  const sync = saved && fields.some((f) => f !== "notes") ? forKlaviyo([saved]) : [];
  if (sync.length) queueKlaviyoSync(sync);
  await auditAdmin(ctx, "contact.update", "contact", v.id, { fields, ...(typeChanged ? { type: { from: before.type, to: v.type } } : {}) });
  revalidatePath("/admin/contacts");
  if (fields.includes("klaviyoHold") && v.klaviyoHold) return ok("Saved. Kept out of Klaviyo, in Admin only.");
  return ok(typeChanged ? "Saved. The type stays as you set it." : "Saved.");
}

/** Deletes one contact (the detail page asks first), then back to the list. */
export async function deleteContact(id: string): Promise<ActionState> {
  const ctx = await requireAdmin("/admin/contacts");
  const parsed = contactIdsSchema.safeParse([id]);
  if (!parsed.success) return fail(GONE);
  const res = await ctx.db.delete(contacts).where(eq(contacts.id, parsed.data[0])).returning({ id: contacts.id });
  if (!res.length) return fail(GONE);
  await auditAdmin(ctx, "contact.delete", "contact", parsed.data[0]);
  revalidatePath("/admin/contacts");
  redirect("/admin/contacts?deleted=1");
}

export type BulkResult = { ok: true; message: string } | { ok: false; message: string };

const contactsWord = (n: number) => `${n} ${n === 1 ? "contact" : "contacts"}`;

/** Change the type of, delete, send to Klaviyo or keep out of Klaviyo the selected contacts. */
export async function bulkContacts(input: unknown): Promise<BulkResult> {
  const ctx = await requireAdmin("/admin/contacts");
  const parsed = bulkSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? "Select at least one contact." };
  const v = parsed.data;
  if (v.intent === "delete") {
    const res = await ctx.db.delete(contacts).where(inArray(contacts.id, v.ids)).returning({ id: contacts.id });
    await auditAdmin(ctx, "contact.bulk_delete", "contact", "-", { count: res.length, ids: res.map((r) => r.id) });
    revalidatePath("/admin/contacts");
    return { ok: true, message: `Deleted ${res.length} ${res.length === 1 ? "contact" : "contacts"}.` };
  }
  if (v.intent === "send" || v.intent === "hold") {
    const hold = v.intent === "hold";
    const res = await ctx.db
      .update(contacts)
      .set({ klaviyoHold: hold, updatedAt: new Date() })
      .where(inArray(contacts.id, v.ids))
      .returning({ id: contacts.id, ...klaviyoCols });
    const sync = hold ? [] : forKlaviyo(res);
    if (sync.length) queueKlaviyoSync(sync);
    await auditAdmin(ctx, hold ? "contact.klaviyo_hold" : "contact.klaviyo_send", "contact", "-", { count: res.length, ids: res.map((r) => r.id) });
    revalidatePath("/admin/contacts");
    if (hold) return { ok: true, message: `Kept ${contactsWord(res.length)} out of Klaviyo. Anyone already there stays until you remove them in Klaviyo.` };
    return {
      ok: true,
      message: klaviyoConfig().enabled
        ? `Sending ${contactsWord(res.length)} to Klaviyo.`
        : `Cleared the hold on ${contactsWord(res.length)}. Klaviyo sync is off here, so nothing was sent.`,
    };
  }
  const res = await ctx.db
    .update(contacts)
    .set({ type: v.type, typeLockedByOwner: true, updatedAt: new Date() })
    .where(inArray(contacts.id, v.ids))
    .returning({ id: contacts.id, ...klaviyoCols });
  const sync = forKlaviyo(res);
  if (sync.length) queueKlaviyoSync(sync);
  await auditAdmin(ctx, "contact.bulk_type", "contact", "-", { count: res.length, type: v.type, ids: res.map((r) => r.id) });
  revalidatePath("/admin/contacts");
  const label = { general: "General", applicant: "Applicants", client: "Clients" }[v.type];
  return { ok: true, message: `Moved ${res.length} ${res.length === 1 ? "contact" : "contacts"} to ${label}.` };
}

/** CSV of the selected contacts (the browser saves it as a file). */
export async function exportSelectedContacts(ids: unknown): Promise<{ ok: true; csv: string; count: number } | { ok: false; message: string }> {
  const ctx = await requireAdmin("/admin/contacts");
  const parsed = contactIdsSchema.safeParse(ids);
  if (!parsed.success) return { ok: false, message: "Select at least one contact." };
  const rows = await adminExportContacts(ctx.db, { ids: parsed.data });
  await auditAdmin(ctx, "contact.export", "contact", "-", { rows: rows.length, selection: true });
  return { ok: true, csv: contactsCsv(rows), count: rows.length };
}

/** Import preview: how many of the file's emails are already contacts. Reads only. */
export async function previewContactImport(emails: unknown): Promise<{ ok: true; existing: number } | { ok: false; message: string }> {
  const ctx = await requireAdmin("/admin/contacts");
  const parsed = previewEmailsSchema.safeParse(emails);
  if (!parsed.success) return { ok: false, message: "That file is too big. Import at most 50,000 rows at a time." };
  const list = [...new Set(parsed.data.map(normalizeEmail).filter(isValidEmail))];
  return { ok: true, existing: await countExisting(ctx.db, list) };
}

/** Saves one part of an import (rows already checked in the browser, checked again here). */
export async function importContactRows(input: unknown): Promise<{ ok: true; result: ImportResult } | { ok: false; message: string }> {
  const ctx = await requireAdmin("/admin/contacts");
  const parsed = importRowsSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: "Some rows couldn't be read. Check the file and try again." };
  const { rows, part, parts, hold } = parsed.data;
  const result = await importContacts(ctx.db, rows, { hold, onChanged: (changed) => queueKlaviyoSync(changed) });
  await auditAdmin(ctx, "contact.import", "contact", "-", { part, parts, rows: rows.length, hold, ...result });
  if (part === parts) revalidatePath("/admin/contacts");
  return { ok: true, result };
}

/** Contacts per "Sync all to Klaviyo" step: about 10 seconds at 3 a second. */
const SYNC_BATCH = 30;

export type KlaviyoBatchResult =
  | { ok: true; done: number; total: number; pushed: number; failed: number; after: string | null }
  | { ok: false; message: string };

/**
 * One step of "Sync all to Klaviyo": the next contacts after `after` (by id), pushed at about 3 a
 * second. The page calls it again with the returned cursor until it is null, showing progress.
 * Held contacts (Admin only) are left out of the query and the total.
 */
export async function syncKlaviyoBatch(input: unknown): Promise<KlaviyoBatchResult> {
  const ctx = await requireAdmin("/admin/contacts");
  const parsed = klaviyoBatchSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: "Couldn't continue the sync. Start it again." };
  const config = klaviyoConfig();
  if (!config.enabled) return { ok: false, message: "Klaviyo sync is off here. It runs on the live site." };
  const { after, done } = parsed.data;
  const notHeld = eq(contacts.klaviyoHold, false);
  const [{ total }] = await ctx.db.select({ total: count() }).from(contacts).where(notHeld);
  const rows = await ctx.db
    .select({ id: contacts.id, ...klaviyoCols })
    .from(contacts)
    .where(after ? and(notHeld, gt(contacts.id, after)) : notHeld)
    .orderBy(asc(contacts.id))
    .limit(SYNC_BATCH);
  const res = await pushKlaviyoProfiles(forKlaviyo(rows), { siteId: config.siteId, perSecond: KLAVIYO_SYNC_ALL_PER_SECOND });
  const next = rows.length === SYNC_BATCH ? rows[rows.length - 1].id : null;
  if (!after || !next) await auditAdmin(ctx, "contact.klaviyo_sync", "contact", "-", { step: after ? "last" : "first", total });
  return { ok: true, done: done + rows.length, total, pushed: res.ok, failed: res.failed, after: next };
}
