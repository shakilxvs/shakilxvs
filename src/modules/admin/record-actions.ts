"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { requireAdmin } from "./context";
import { revalidateContent } from "./revalidate";
import { fail, ok, type ActionState } from "./state";
import { auditAdmin } from "./write";
import {
  KINDS,
  RECORD_KINDS,
  deleteBlocked,
  deleteRecords,
  duplicateRecord,
  getRecords,
  recordName,
  setRecordStatus,
  type RecordKind,
} from "./records";

/** What a bulk change can be undone to: each row's status before it. */
export type UndoState = { kind: RecordKind; rows: { id: string; status: string }[] };
export type BulkState = ActionState & { undo?: UndoState };

const kindSchema = z.enum(RECORD_KINDS);
const idsSchema = z.array(z.uuid()).min(1).max(200);
const BULK_INTENTS = ["unpublish", "archive", "restore", "delete"] as const;
type BulkIntent = (typeof BULK_INTENTS)[number];

const plural = (n: number, kind: RecordKind) => `${n} ${n === 1 ? KINDS[kind].noun : KINDS[kind].nouns}`;

/** A draft copy of one record; the editor opens on the copy (?copied=1 says so). */
export async function duplicateRecordAction(kind: RecordKind, id: string): Promise<ActionState> {
  const k = kindSchema.safeParse(kind);
  const i = z.uuid().safeParse(id);
  if (!k.success || !i.success) return fail("That item could not be found.");
  const ctx = await requireAdmin(KINDS[k.data].base);
  const [row] = await getRecords(ctx.db, k.data, [i.data]);
  if (!row) return fail("That item no longer exists.");
  const copyId = await duplicateRecord(ctx.db, k.data, row, ctx.actorId);
  await auditAdmin(ctx, `${k.data}.duplicate`, k.data, copyId, { from: row.id });
  redirect(`${KINDS[k.data].base}/${copyId}?copied=1`);
}

/** Deletes one record for good (never a live one). The editor goes back to its list. */
export async function deleteRecordAction(kind: RecordKind, id: string): Promise<ActionState> {
  const k = kindSchema.safeParse(kind);
  const i = z.uuid().safeParse(id);
  if (!k.success || !i.success) return fail("That item could not be found.");
  const ctx = await requireAdmin(KINDS[k.data].base);
  const rows = await getRecords(ctx.db, k.data, [i.data]);
  if (!rows.length) redirect(`${KINDS[k.data].base}?deleted=1`);
  const blocked = await deleteBlocked(ctx.db, k.data, rows);
  if (blocked) return fail(blocked);
  await deleteRecords(ctx.db, k.data, [i.data]);
  await auditAdmin(ctx, `${k.data}.delete`, k.data, i.data, { name: recordName(k.data, rows[0]), slug: rows[0].slug, status: rows[0].status });
  revalidateContent(KINDS[k.data].tag);
  redirect(`${KINDS[k.data].base}?deleted=1`);
}

/** List bulk bar: unpublish, archive, restore or delete the ticked rows. Status changes can be undone. */
export async function bulkRecordsAction(_prev: BulkState, fd: FormData): Promise<BulkState> {
  const k = kindSchema.safeParse(fd.get("kind"));
  if (!k.success) return fail("Unknown list.");
  const ctx = await requireAdmin(KINDS[k.data].base);
  const intent = z.enum(BULK_INTENTS).safeParse(fd.get("intent"));
  const ids = idsSchema.safeParse(fd.getAll("ids").map(String));
  if (!intent.success) return fail("Pick an action.");
  if (!ids.success) return fail("Tick at least one row first.");
  const rows = await getRecords(ctx.db, k.data, ids.data);
  if (!rows.length) return fail("Those items no longer exist.");

  if (intent.data === "delete") {
    const blocked = await deleteBlocked(ctx.db, k.data, rows);
    if (blocked) return fail(blocked);
    await deleteRecords(ctx.db, k.data, rows.map((r) => r.id));
    for (const r of rows) await auditAdmin(ctx, `${k.data}.delete`, k.data, r.id, { name: recordName(k.data, r), slug: r.slug, status: r.status, bulk: true });
    revalidateContent(KINDS[k.data].tag);
    return ok(`Deleted ${plural(rows.length, k.data)}.`);
  }

  const to: Record<Exclude<BulkIntent, "delete">, string> = { unpublish: "draft", archive: "archived", restore: "draft" };
  const target = to[intent.data];
  // Only rows the action applies to: restore touches archived rows, unpublish live ones.
  const applies = rows.filter((r) =>
    intent.data === "restore" ? r.status === "archived" : intent.data === "unpublish" ? r.status === "published" : r.status !== "archived",
  );
  if (!applies.length) {
    const why = { unpublish: "None of them is live.", archive: "They are already archived.", restore: "None of them is archived." }[intent.data];
    return fail(why);
  }
  await setRecordStatus(ctx.db, k.data, applies.map((r) => r.id), target, ctx.actorId);
  for (const r of applies) await auditAdmin(ctx, `${k.data}.${intent.data}`, k.data, r.id, { status: { from: r.status, to: target }, bulk: true });
  revalidateContent(KINDS[k.data].tag);
  const verb = { unpublish: "Moved to drafts", archive: "Archived", restore: "Restored to drafts" }[intent.data];
  return {
    ...ok(`${verb}: ${plural(applies.length, k.data)}.`),
    undo: { kind: k.data, rows: applies.map((r) => ({ id: r.id, status: r.status })) },
  };
}

/** Puts rows back to the statuses they had before a bulk change. */
export async function undoBulkAction(undo: UndoState): Promise<ActionState> {
  const parsed = z
    .object({ kind: kindSchema, rows: z.array(z.object({ id: z.uuid(), status: z.enum(["draft", "published", "archived", "paused", "closed", "under_review", "filled"]) })).min(1).max(200) })
    .safeParse(undo);
  if (!parsed.success) return fail("Nothing to undo.");
  const { kind, rows } = parsed.data;
  const ctx = await requireAdmin(KINDS[kind].base);
  const byStatus = new Map<string, string[]>();
  for (const r of rows) byStatus.set(r.status, [...(byStatus.get(r.status) ?? []), r.id]);
  for (const [status, ids] of byStatus) await setRecordStatus(ctx.db, kind, ids, status, ctx.actorId);
  for (const r of rows) await auditAdmin(ctx, `${kind}.undo`, kind, r.id, { status: { to: r.status } });
  revalidateContent(KINDS[kind].tag);
  return ok(`Undone: ${plural(rows.length, kind)} back as they were.`);
}
