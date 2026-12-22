"use server";

import { asc, count, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { clients, invoiceItems, invoices } from "@/lib/db/schema";
import { requireAdmin } from "@/modules/admin/context";
import { fail, type ActionState } from "@/modules/admin/state";
import { auditAdmin } from "@/modules/admin/write";
import { createInvoice, PaymentError } from "./service";

const uuid = z.uuid();
const refresh = () => revalidatePath("/admin", "layout");

/**
 * Deletes an archived client with no invoices (e.g. one made by mistake). Clients with invoices
 * stay archived: invoices and payments are financial records.
 */
export async function deleteClient(id: string): Promise<ActionState> {
  const ctx = await requireAdmin("/admin/clients");
  if (!uuid.safeParse(id).success) return fail("This client no longer exists.");
  const [row] = await ctx.db.select({ id: clients.id, name: clients.name, archivedAt: clients.archivedAt }).from(clients).where(eq(clients.id, id)).limit(1);
  if (!row) redirect("/admin/clients?deleted=1");
  if (!row.archivedAt) return fail("Archive this client first, then delete it.");
  const [n] = await ctx.db.select({ n: count() }).from(invoices).where(eq(invoices.clientId, id));
  if (Number(n?.n ?? 0)) return fail("This client has invoices, which are kept as financial records. Keep the client archived instead.");
  await ctx.db.delete(clients).where(eq(clients.id, id));
  await auditAdmin(ctx, "client.delete", "client", id, { name: row.name });
  refresh();
  redirect("/admin/clients?deleted=1");
}

/** Deletes a draft invoice. Issued invoices can only be voided. */
export async function deleteDraftInvoice(id: string): Promise<ActionState> {
  const ctx = await requireAdmin("/admin/payments");
  if (!uuid.safeParse(id).success) return fail("This invoice no longer exists.");
  const [row] = await ctx.db.select({ id: invoices.id, number: invoices.number, status: invoices.status }).from(invoices).where(eq(invoices.id, id)).limit(1);
  if (!row) redirect("/admin/payments");
  if (row.status !== "draft") return fail("Only drafts can be deleted. Void an issued invoice instead.");
  await ctx.db.delete(invoices).where(eq(invoices.id, id));
  await auditAdmin(ctx, "invoice.delete", "invoice", id, { number: row.number });
  refresh();
  redirect("/admin/payments");
}

/** Starts a new draft from any invoice: same client, items, currency, tax and notes; today's dates. */
export async function duplicateInvoice(id: string): Promise<ActionState> {
  const ctx = await requireAdmin("/admin/payments");
  if (!uuid.safeParse(id).success) return fail("This invoice no longer exists.");
  const [src] = await ctx.db.select().from(invoices).where(eq(invoices.id, id)).limit(1);
  if (!src) return fail("This invoice no longer exists.");
  const items = await ctx.db.select().from(invoiceItems).where(eq(invoiceItems.invoiceId, id)).orderBy(asc(invoiceItems.sortOrder));
  const today = new Date().toISOString().slice(0, 10);
  const span = Math.max(0, Date.parse(src.dueDate) - Date.parse(src.issueDate));
  const due = new Date(Date.now() + span).toISOString().slice(0, 10);
  let copyId: string;
  try {
    const made = await createInvoice(
      { db: ctx.db, actorId: ctx.actorId, ip: ctx.ip, userAgent: ctx.userAgent },
      {
        clientId: src.clientId,
        title: src.title,
        currency: src.currency,
        issueDate: today,
        dueDate: due,
        discountMinor: src.discountMinor,
        taxRateBp: src.taxRateBp,
        notes: src.notes,
        emailCheck: src.emailCheck,
        items: items.map((it) => ({ description: it.description, quantity: it.quantity, unitMinor: it.unitMinor })),
      },
    );
    copyId = made.id;
  } catch (err) {
    if (err instanceof PaymentError) return fail(err.message);
    throw err;
  }
  await auditAdmin(ctx, "invoice.duplicate", "invoice", copyId, { from: src.number });
  refresh();
  redirect(`/admin/invoices/${copyId}?copied=1`);
}
