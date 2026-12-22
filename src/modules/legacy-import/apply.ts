/**
 * Compares a legacy plan with the target database and (only when `write` is true) applies it in
 * one transaction. Idempotent: every row is matched first, so a re-run inserts nothing new.
 *
 * Update policy: an existing row is never overwritten. Only empty fields (null, "", [], {}) are
 * filled from the legacy data, so admin edits and the curated seed always win.
 */
import { and, eq, inArray, sql } from "drizzle-orm";
import type { Db } from "@/lib/db";
import {
  auditLog,
  clients,
  inquiries,
  inquiryNotes,
  invoiceItems,
  invoices,
  legacyRecords,
  logPosts,
  payments,
  posts,
  projects,
  roles,
  siteSettings,
  testimonials,
  users,
} from "@/lib/db/schema";
import { newInvoiceRef } from "@/modules/payments/ref";
import type { Plan } from "./map";
import { LEGACY_CLOUDS, norm } from "./normalize";

export type TableReport = { insert: number; update: number; unchanged: number; skipped: number };
export type ImportReport = {
  tables: Record<string, TableReport>;
  /** Human-readable diff lines. Never contains emails or private names. */
  diff: string[];
  skipped: { collection: string; id: string; reason: string }[];
  warnings: string[];
};

const blank = (): TableReport => ({ insert: 0, update: 0, unchanged: 0, skipped: 0 });

function isEmpty(v: unknown): boolean {
  if (v == null) return true;
  if (typeof v === "string") return v.trim() === "";
  if (Array.isArray(v)) return v.length === 0;
  if (typeof v === "object" && !(v instanceof Date)) return Object.keys(v as object).length === 0;
  return false;
}

/** Fields of `next` that are empty on `current` and set in `next`. Never touches non-empty fields. */
export function fillEmpty(current: Record<string, unknown>, next: Record<string, unknown>, fields: string[]): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const f of fields) if (isEmpty(current[f]) && !isEmpty(next[f])) out[f] = next[f];
  return out;
}

/** Only fields an import may fill on an existing content row (status, order and flags are the owner's). */
const PROJECT_FILL = ["client", "summary", "body", "tags", "image", "liveUrl"];
const POST_FILL = ["excerpt", "body", "tags", "cover", "publishedOn"];
const LOG_FILL = ["title", "caption", "media", "src", "tags"];
const CLIENT_FILL = ["company", "phone", "country", "address"];

type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];
type Exec = Db | Tx;

export type ApplyOptions = {
  write: boolean;
  /** The admin who records imported "paid" payments. Required to import paid invoices. */
  ownerEmail?: string;
  /** Cloud name for the stored-URL rewrite (D-021). */
  cloud: string;
  /** Also rewrite legacy cloud URLs already stored in the target DB. */
  rewriteStored?: boolean;
};

/** Columns that may hold full Cloudinary URLs (text or jsonb), for the D-021 rewrite. */
const URL_COLUMNS: [string, string][] = [
  ["projects", "image"],
  ["projects", "body"],
  ["posts", "cover"],
  ["posts", "body"],
  ["log_posts", "media"],
  ["log_posts", "src"],
  ["people", "photo"],
  ["media", "url"],
  ["client_logos", "logo"],
  ["legacy_records", "data"],
];

export async function applyPlan(db: Db, plan: Plan, opts: ApplyOptions): Promise<ImportReport> {
  const report: ImportReport = { tables: {}, diff: [], skipped: [...plan.skipped], warnings: [] };
  const t = (name: string) => (report.tables[name] ??= blank());

  const run = async (x: Exec) => {
    // ------------------------------------------------ projects (match slug, then title)
    const existingProjects = await x.select().from(projects);
    for (const p of plan.projects) {
      const cur =
        existingProjects.find((r) => r.slug === p.row.slug) ?? existingProjects.find((r) => norm(r.title) === norm(p.row.title));
      if (!cur) {
        t("projects").insert++;
        report.diff.push(`+ projects  ${p.row.slug} (${p.row.status}${p.row.needsReview ? ", needs review" : ""})`);
        if (opts.write) await x.insert(projects).values(p.row);
        existingProjects.push({ ...p.row, id: "" } as unknown as (typeof existingProjects)[number]);
        continue;
      }
      const set = fillEmpty(cur, p.row, PROJECT_FILL);
      if (Object.keys(set).length) {
        t("projects").update++;
        report.diff.push(`~ projects  ${cur.slug}: fill ${Object.keys(set).join(", ")}`);
        if (opts.write) await x.update(projects).set(set).where(eq(projects.id, cur.id));
      } else t("projects").unchanged++;
    }

    // ------------------------------------------------ posts
    const existingPosts = await x.select().from(posts);
    for (const p of plan.posts) {
      const cur = existingPosts.find((r) => r.slug === p.row.slug) ?? existingPosts.find((r) => norm(r.title) === norm(p.row.title));
      if (!cur) {
        t("posts").insert++;
        report.diff.push(`+ posts     ${p.row.slug} (${p.row.status})`);
        if (opts.write) await x.insert(posts).values(p.row);
        existingPosts.push({ ...p.row, id: "" } as unknown as (typeof existingPosts)[number]);
        continue;
      }
      const set = fillEmpty(cur, p.row, POST_FILL);
      if (Object.keys(set).length) {
        t("posts").update++;
        report.diff.push(`~ posts     ${cur.slug}: fill ${Object.keys(set).join(", ")}`);
        if (opts.write) await x.update(posts).set(set).where(eq(posts.id, cur.id));
      } else t("posts").unchanged++;
    }

    // ------------------------------------------------ log posts (slug = legacy id)
    const existingLogs = await x.select().from(logPosts);
    for (const p of plan.logPosts) {
      const cur =
        existingLogs.find((r) => r.slug === p.row.slug) ??
        (p.row.title ? existingLogs.find((r) => r.title && norm(r.title) === norm(p.row.title)) : undefined);
      if (!cur) {
        t("log_posts").insert++;
        report.diff.push(`+ log_posts ${p.row.slug} (${p.row.type}, ${p.row.status})`);
        if (opts.write) await x.insert(logPosts).values(p.row);
        existingLogs.push({ ...p.row, id: "" } as unknown as (typeof existingLogs)[number]);
        continue;
      }
      const set = fillEmpty(cur, p.row, LOG_FILL);
      if (Object.keys(set).length) {
        t("log_posts").update++;
        report.diff.push(`~ log_posts ${cur.slug}: fill ${Object.keys(set).join(", ")}`);
        if (opts.write) await x.update(logPosts).set(set).where(eq(logPosts.id, cur.id));
      } else t("log_posts").unchanged++;
    }

    // ------------------------------------------------ testimonials (source id, then same name + words)
    const existingT = await x.select({ id: testimonials.id, source: testimonials.source, name: testimonials.name, quote: testimonials.quote }).from(testimonials);
    for (const p of plan.testimonials) {
      const dup =
        existingT.find((r) => r.source === p.row.source) ??
        existingT.find((r) => norm(r.name) === norm(p.row.name) && norm(r.quote) === norm(p.row.quote));
      if (dup) {
        t("testimonials").unchanged++;
        continue;
      }
      t("testimonials").insert++;
      report.diff.push(`+ testimonials ${p.row.source} (${p.row.status}) by ${p.row.name.trim()}`);
      if (opts.write) await x.insert(testimonials).values(p.row);
      existingT.push({ id: "", source: p.row.source, name: p.row.name, quote: p.row.quote });
    }

    // ------------------------------------------------ clients (match email)
    const clientIdByLegacy = new Map<string, string>();
    const existingClients = await x.select().from(clients);
    for (const p of plan.clients) {
      const cur = existingClients.find((r) => r.email.toLowerCase() === p.row.email);
      if (!cur) {
        t("clients").insert++;
        report.diff.push(`+ clients   legacy ${p.legacyId}`);
        if (opts.write) {
          const [row] = await x.insert(clients).values(p.row).returning();
          existingClients.push(row);
          clientIdByLegacy.set(p.legacyId, row.id);
        } else {
          clientIdByLegacy.set(p.legacyId, `new:${p.legacyId}`);
          existingClients.push({ ...p.row, id: `new:${p.legacyId}` } as unknown as (typeof existingClients)[number]);
        }
        continue;
      }
      clientIdByLegacy.set(p.legacyId, cur.id);
      const set = fillEmpty(cur, p.row, CLIENT_FILL);
      if (Object.keys(set).length) {
        t("clients").update++;
        report.diff.push(`~ clients   legacy ${p.legacyId}: fill ${Object.keys(set).join(", ")}`);
        if (opts.write) await x.update(clients).set(set).where(eq(clients.id, cur.id));
      } else t("clients").unchanged++;
    }

    // ------------------------------------------------ invoices (+ items, + payment when paid)
    let ownerId: string | null = null;
    if (plan.invoices.some((i) => i.paid)) {
      const admins = await x
        .select({ id: users.id, email: users.email })
        .from(users)
        .innerJoin(roles, and(eq(roles.userId, users.id), eq(roles.role, "admin")));
      const owner = opts.ownerEmail ? admins.find((a) => a.email.toLowerCase() === opts.ownerEmail!.toLowerCase()) : admins[0];
      ownerId = owner?.id ?? null;
      if (!ownerId) report.warnings.push("No admin account in the target DB: paid legacy invoices are skipped. Run admin:grant first.");
    }
    const numbers = new Set((await x.select({ n: invoices.number }).from(invoices)).map((r) => r.n));
    for (const p of plan.invoices) {
      if (numbers.has(p.row.number)) {
        t("invoices").unchanged++;
        continue;
      }
      const clientId = clientIdByLegacy.get(p.clientLegacyId);
      if (!clientId) {
        t("invoices").skipped++;
        report.skipped.push({ collection: "portal_invoices", id: p.legacyId, reason: "its client was not imported" });
        continue;
      }
      if (p.paid && !ownerId) {
        t("invoices").skipped++;
        report.skipped.push({ collection: "portal_invoices", id: p.legacyId, reason: "paid, but no admin to record the payment" });
        continue;
      }
      t("invoices").insert++;
      report.diff.push(`+ invoices  ${p.row.number} (${p.row.status}, legacy "${p.legacyStatus}")`);
      numbers.add(p.row.number);
      if (!opts.write) {
        if (p.paid) t("payments").insert++;
        continue;
      }
      const paidMinor = p.paid ? p.row.totalMinor : 0;
      const [inv] = await x
        .insert(invoices)
        .values({
          ...p.row,
          ref: newInvoiceRef(),
          clientId,
          paidMinor,
          paidAt: p.paid ? new Date(`${p.paid.receivedOn}T00:00:00Z`) : null,
          createdBy: ownerId,
        })
        .returning({ id: invoices.id });
      await x.insert(invoiceItems).values(p.items.map((i) => ({ ...i, invoiceId: inv.id })));
      if (p.paid) {
        t("payments").insert++;
        await x.insert(payments).values({
          invoiceId: inv.id,
          receiptNumber: `LEG-RC-${p.legacyId.slice(0, 12)}`,
          amountMinor: p.row.totalMinor,
          currency: p.row.currency,
          method: "legacy",
          methodLabel: "Legacy client portal",
          reference: p.paid.reference,
          receivedOn: p.paid.receivedOn,
          recordedBy: ownerId,
          note: "Imported: this invoice was marked Paid in the legacy client portal.",
        });
      }
    }

    // ------------------------------------------------ inquiries (+ reply notes), ref LG-<id>
    const refs = new Set(
      plan.inquiries.length
        ? (await x.select({ r: inquiries.ref }).from(inquiries).where(inArray(inquiries.ref, plan.inquiries.map((i) => i.row.ref)))).map((r) => r.r)
        : [],
    );
    for (const p of plan.inquiries) {
      if (refs.has(p.row.ref)) {
        t("inquiries").unchanged++;
        continue;
      }
      t("inquiries").insert++;
      report.diff.push(`+ inquiries ${p.row.ref} (${p.row.status}${p.row.archivedAt ? ", archived" : ""}, ${p.notes.length} reply notes)`);
      if (opts.write) {
        const [row] = await x
          .insert(inquiries)
          .values({ ...p.row, updatedAt: p.row.createdAt, statusChangedAt: p.row.status === "new" ? null : p.row.createdAt })
          .returning({ id: inquiries.id });
        if (p.notes.length) await x.insert(inquiryNotes).values(p.notes.map((n) => ({ ...n, inquiryId: row.id })));
      }
    }

    // ------------------------------------------------ settings: socials only when none are set
    if (plan.socials.length) {
      const [s] = await x.select({ socials: siteSettings.socials }).from(siteSettings).where(eq(siteSettings.id, 1)).limit(1);
      if (s && isEmpty(s.socials)) {
        t("site_settings").update++;
        report.diff.push(`~ site_settings socials: ${plan.socials.map((x) => x.label).join(", ")}`);
        if (opts.write) await x.update(siteSettings).set({ socials: plan.socials }).where(eq(siteSettings.id, 1));
      } else t("site_settings").unchanged++;
    }

    // ------------------------------------------------ legacy_records archive (insert missing, refresh changed)
    const existingArchive = new Map(
      (await x.select({ c: legacyRecords.collection, s: legacyRecords.sourceId, d: legacyRecords.data }).from(legacyRecords)).map((r) => [
        `${r.c}/${r.s}`,
        canonical(r.d),
      ]),
    );
    for (const a of plan.archive) {
      const key = `${a.collection}/${a.sourceId}`;
      const before = existingArchive.get(key);
      if (before === undefined) {
        t("legacy_records").insert++;
        if (opts.write) await x.insert(legacyRecords).values(a);
      } else if (before !== canonical(a.data)) {
        t("legacy_records").update++;
        if (opts.write)
          await x
            .update(legacyRecords)
            .set({ data: a.data, importedAt: new Date() })
            .where(and(eq(legacyRecords.collection, a.collection), eq(legacyRecords.sourceId, a.sourceId)));
      } else t("legacy_records").unchanged++;
    }

    // ------------------------------------------------ D-021: rewrite stored legacy cloud URLs
    if (opts.rewriteStored) {
      for (const [table, col] of URL_COLUMNS) {
        for (const old of LEGACY_CLOUDS) {
          if (old === opts.cloud) continue;
          const from = `res.cloudinary.com/${old}/`;
          const to = `res.cloudinary.com/${opts.cloud}/`;
          const like = `%${from}%`;
          const [{ n }] = rowsOf<{ n: number }>(
            await x.execute(sql`select count(*)::int as n from ${sql.identifier(table)} where ${sql.identifier(col)}::text like ${like}`),
          );
          if (!n) continue;
          t(`rewrite:${table}.${col}`).update += n;
          report.diff.push(`~ ${table}.${col}: ${n} rows point at ${old}, rewritten to ${opts.cloud}`);
          if (opts.write) {
            await x.execute(
              sql`update ${sql.identifier(table)} set ${sql.identifier(col)} = replace(${sql.identifier(col)}::text, ${from}, ${to})::${sql.raw(
                await columnType(x, table, col),
              )} where ${sql.identifier(col)}::text like ${like}`,
            );
          }
        }
      }
    }

    if (opts.write) {
      await x.insert(auditLog).values({
        actorId: ownerId,
        action: "legacy.import",
        entity: "legacy_import",
        entityId: new Date().toISOString(),
        diff: { tables: report.tables, skipped: report.skipped.length },
      });
    }
  };

  if (opts.write) await db.transaction(async (tx) => run(tx));
  else await run(db);
  for (const s of plan.skipped) t(`skipped:${s.collection}`).skipped++;
  return report;
}

async function columnType(x: Exec, table: string, col: string): Promise<string> {
  const res = await x.execute(
    sql`select data_type from information_schema.columns where table_schema = 'public' and table_name = ${table} and column_name = ${col}`,
  );
  const type = rowsOf<{ data_type?: string }>(res)[0]?.data_type;
  return type === "jsonb" ? "jsonb" : "text";
}

/** JSON with sorted keys, so jsonb (which reorders keys) compares equal to the source. */
export function canonical(v: unknown): string {
  const sort = (x: unknown): unknown =>
    Array.isArray(x)
      ? x.map(sort)
      : x && typeof x === "object"
        ? Object.fromEntries(Object.keys(x).sort().map((k) => [k, sort((x as Record<string, unknown>)[k])]))
        : x;
  return JSON.stringify(sort(v));
}

/** `execute()` result rows (same shape on Neon and PGlite). */
function rowsOf<T>(res: unknown): T[] {
  return ((res as { rows?: T[] }).rows ?? []) as T[];
}
