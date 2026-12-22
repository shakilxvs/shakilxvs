import "server-only";
import { and, count, desc, eq, gte, inArray, isNotNull, max, or, sql } from "drizzle-orm";
import type { Db } from "@/lib/db";
import { assistantUsage, emailLog, emailQueue, roles, sessions, settings, users } from "@/lib/db/schema";
import { normalizeEmail } from "@/lib/auth/roles";
// The generated migration journal: the migrations this build ships with.
import journal from "../../../drizzle/meta/_journal.json";

/** Admin → System reads. Every query selects named columns: tokens, secrets and hashes never leave the DB. */

// ---------------------------------------------------------------- database

export type DbHealth = { ok: true; ms: number } | { ok: false; ms: number; error: string };

export async function checkDatabase(db: Db): Promise<DbHealth> {
  const started = performance.now();
  try {
    await db.execute(sql`select 1`);
    return { ok: true, ms: Math.round(performance.now() - started) };
  } catch (err) {
    const code = (err as { code?: string; cause?: { code?: string } })?.cause?.code ?? (err as { code?: string })?.code;
    return { ok: false, ms: Math.round(performance.now() - started), error: code ? `Error ${code}` : (err as Error).name || "Error" };
  }
}

type JournalEntry = { idx: number; when: number; tag: string };

export type MigrationStatus = {
  /** Migrations this build ships with. */
  shipped: number;
  /** Rows in the database's migration table. */
  applied: number;
  /** The newest migration this build ships with. */
  expectedTag: string;
  /** The newest migration the database has, by name when this build knows it. */
  latestTag: string | null;
  /** Shipped migrations the database hasn't run yet. */
  pending: string[];
  /** The database has a newer migration than this build (a newer deployment ran it). */
  ahead: boolean;
};

/**
 * Pure comparison, same rule as drizzle's migrator: a migration is pending when its journal
 * `when` is newer than the newest `created_at` in the migration table.
 */
export function compareMigrations(entries: readonly JournalEntry[], appliedCreatedAt: readonly number[]): MigrationStatus {
  const latest = appliedCreatedAt.length ? Math.max(...appliedCreatedAt) : -Infinity;
  const last = entries.at(-1);
  return {
    shipped: entries.length,
    applied: appliedCreatedAt.length,
    expectedTag: last?.tag ?? "none",
    latestTag: entries.find((e) => e.when === latest)?.tag ?? (appliedCreatedAt.length ? "unknown to this build" : null),
    pending: entries.filter((e) => e.when > latest).map((e) => e.tag),
    ahead: Boolean(last) && latest > (last?.when ?? 0),
  };
}

export async function migrationStatus(db: Db): Promise<MigrationStatus | { error: string }> {
  try {
    const res = await db.execute(sql`select created_at from drizzle.__drizzle_migrations`);
    const rows = ((res as { rows?: { created_at: string | number }[] }).rows ?? []).map((r) => Number(r.created_at));
    return compareMigrations(journal.entries, rows);
  } catch {
    return { error: "The migration table can't be read." };
  }
}

// ---------------------------------------------------------------- cron

export const CRON_KEY = "system.cron.daily";

export type CronRun = { at: string; ok: boolean; ms: number; summary: string };

/** The daily job records its last run here (Admin → System shows it). Never throws. */
export async function recordCronRun(db: Db, run: CronRun) {
  try {
    await db
      .insert(settings)
      .values({ key: CRON_KEY, value: run })
      .onConflictDoUpdate({ target: settings.key, set: { value: run, updatedAt: new Date() } });
  } catch (err) {
    console.error(JSON.stringify({ event: "cron.heartbeat_failed", error: (err as Error).name }));
  }
}

export async function lastCronRun(db: Db): Promise<CronRun | null> {
  const [row] = await db.select({ value: settings.value }).from(settings).where(eq(settings.key, CRON_KEY)).limit(1);
  const v = row?.value as Partial<CronRun> | undefined;
  return v && typeof v.at === "string" ? { at: v.at, ok: v.ok === true, ms: Number(v.ms ?? 0), summary: String(v.summary ?? "") } : null;
}

/** The job runs daily at 03:00 UTC (vercel.json). Past 26 hours it has missed a run. */
export const CRON_STALE_MS = 26 * 60 * 60 * 1000;

export function cronHealth(run: CronRun | null, now = Date.now()): "never" | "failed" | "stale" | "ok" {
  if (!run) return "never";
  if (!run.ok) return "failed";
  return now - new Date(run.at).getTime() > CRON_STALE_MS ? "stale" : "ok";
}

// ---------------------------------------------------------------- admins

export type AdminAccount = {
  email: string;
  name: string | null;
  hasAccount: boolean;
  hasRole: boolean;
  allowListed: boolean;
  twoFactor: boolean;
  lastActive: Date | null;
};

/**
 * Everyone with owner access or a claim to it: the ADMIN_EMAILS allow-list and every admin role.
 * Access needs all three of role, allow-list and TOTP (lib/auth/roles.ts), so each is shown.
 */
export async function adminAccounts(db: Db, adminEmails: readonly string[]): Promise<AdminAccount[]> {
  const allow = [...new Set(adminEmails.map(normalizeEmail))];
  const roleHolders = await db.select({ userId: roles.userId }).from(roles).where(eq(roles.role, "admin"));
  const roleIds = new Set(roleHolders.map((r) => r.userId));
  const match = [
    ...(roleIds.size ? [inArray(users.id, [...roleIds])] : []),
    ...(allow.length ? [inArray(sql`lower(${users.email})`, allow)] : []),
  ];
  const found = match.length
    ? await db
        .select({ id: users.id, email: users.email, name: users.name, twoFactor: users.twoFactorEnabled })
        .from(users)
        .where(or(...match))
    : [];
  const ids = found.map((u) => u.id);
  const active = ids.length
    ? await db.select({ userId: sessions.userId, at: max(sessions.updatedAt) }).from(sessions).where(inArray(sessions.userId, ids)).groupBy(sessions.userId)
    : [];
  const lastActive = new Map(active.map((a) => [a.userId, a.at ? new Date(a.at) : null]));

  const rows: AdminAccount[] = found.map((u) => ({
    email: u.email,
    name: u.name,
    hasAccount: true,
    hasRole: roleIds.has(u.id),
    allowListed: allow.includes(normalizeEmail(u.email)),
    twoFactor: Boolean(u.twoFactor),
    lastActive: lastActive.get(u.id) ?? null,
  }));
  const known = new Set(found.map((u) => normalizeEmail(u.email)));
  for (const email of allow) {
    if (!known.has(email)) rows.push({ email, name: null, hasAccount: false, hasRole: false, allowListed: true, twoFactor: false, lastActive: null });
  }
  return rows.sort((a, b) => a.email.localeCompare(b.email));
}

/** Whether this row can open the owner console, and if not, why. */
export function adminAccess(a: AdminAccount): { ok: boolean; reason: string } {
  if (!a.hasAccount) return { ok: false, reason: "On ADMIN_EMAILS, no account yet" };
  if (!a.allowListed) return { ok: false, reason: "Admin role, but not on ADMIN_EMAILS" };
  if (!a.hasRole) return { ok: false, reason: "On ADMIN_EMAILS, no admin role" };
  if (!a.twoFactor) return { ok: false, reason: "Two-factor not set up" };
  return { ok: true, reason: "Full access" };
}

// ---------------------------------------------------------------- sign-ins

export type SignIn = { email: string; at: Date; lastActive: Date; expires: Date; ip: string | null; device: string };

/** Open sessions, newest sign-in first. Signing out (or a password reset) removes a session. */
export async function recentSignIns(db: Db, limit = 15): Promise<SignIn[]> {
  const rows = await db
    .select({
      email: users.email,
      at: sessions.createdAt,
      lastActive: sessions.updatedAt,
      expires: sessions.expiresAt,
      ip: sessions.ipAddress,
      userAgent: sessions.userAgent,
    })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .orderBy(desc(sessions.createdAt))
    .limit(limit);
  return rows.map((r) => ({ email: r.email, at: r.at, lastActive: r.lastActive, expires: r.expires, ip: shortIp(r.ip), device: deviceLabel(r.userAgent) }));
}

/** "Chrome on macOS" from a user agent; enough to spot a sign-in you don't recognise. */
/** Sessions can store IPv6 fully expanded (0000:…:0001); show the usual short form (::1). */
export function shortIp(ip: string | null | undefined): string | null {
  if (!ip) return null;
  if (!ip.includes(":")) return ip;
  try {
    return new URL(`http://[${ip}]`).hostname.slice(1, -1);
  } catch {
    return ip;
  }
}

export function deviceLabel(ua: string | null | undefined): string {
  if (!ua) return "Unknown device";
  const browser = /Edg\//.test(ua)
    ? "Edge"
    : /OPR\/|Opera/.test(ua)
      ? "Opera"
      : /Firefox\//.test(ua)
        ? "Firefox"
        : /Chrome\/|CriOS\//.test(ua)
          ? "Chrome"
          : /Safari\//.test(ua)
            ? "Safari"
            : /curl|node|undici|python|Go-http/i.test(ua)
              ? "Script"
              : "Browser";
  const os = /iPhone|iPad|iPod/.test(ua)
    ? "iOS"
    : /Android/.test(ua)
      ? "Android"
      : /Mac OS X|Macintosh/.test(ua)
        ? "macOS"
        : /Windows/.test(ua)
          ? "Windows"
          : /CrOS/.test(ua)
            ? "ChromeOS"
            : /Linux/.test(ua)
              ? "Linux"
              : null;
  return os ? `${browser} on ${os}` : browser;
}

// ---------------------------------------------------------------- email backlog and errors

export async function emailBacklog(db: Db) {
  const [agg] = await db
    .select({
      waiting: count(),
      retrying: sql<number>`count(*) filter (where ${emailQueue.attempts} > 0)::int`,
      oldest: sql<Date | null>`min(${emailQueue.createdAt})`,
    })
    .from(emailQueue);
  return { waiting: Number(agg?.waiting ?? 0), retrying: Number(agg?.retrying ?? 0), oldest: agg?.oldest ? new Date(agg.oldest) : null };
}

export type RecentError = { at: Date; source: string; message: string };

const ERROR_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;
const FAILED_EMAIL = ["failed", "bounced", "complained"] as const;

/**
 * Errors the app keeps in the database, newest first: failed or bounced email, queued email
 * that keeps failing, assistant provider errors and a failed daily job. Messages are the
 * short, PII-free reasons already stored. Server exceptions are in Vercel's runtime logs.
 */
export async function recentErrors(db: Db, cron: CronRun | null, now = Date.now(), limit = 12): Promise<RecentError[]> {
  const since = new Date(now - ERROR_WINDOW_MS);
  const [mail, queued, assistant] = await Promise.all([
    db
      .select({ at: emailLog.createdAt, template: emailLog.template, status: emailLog.status, error: emailLog.error, last: emailLog.lastEventAt })
      .from(emailLog)
      .where(and(inArray(emailLog.status, [...FAILED_EMAIL]), gte(emailLog.createdAt, since)))
      .orderBy(desc(emailLog.createdAt))
      .limit(limit),
    db
      .select({ at: emailQueue.updatedAt, template: emailQueue.template, attempts: emailQueue.attempts, error: emailQueue.lastError })
      .from(emailQueue)
      .where(isNotNull(emailQueue.lastError))
      .orderBy(desc(emailQueue.updatedAt))
      .limit(limit),
    db
      .select({ at: assistantUsage.lastErrorAt, errors: assistantUsage.llmErrors, error: assistantUsage.lastError })
      .from(assistantUsage)
      .where(and(isNotNull(assistantUsage.lastError), gte(assistantUsage.lastErrorAt, since)))
      .orderBy(desc(assistantUsage.lastErrorAt))
      .limit(limit),
  ]);
  const out: RecentError[] = [
    ...mail.map((m) => ({
      at: m.last ?? m.at,
      source: "Email",
      message: `${m.template}: ${m.status}${m.error ? ` (${m.error})` : ""}`,
    })),
    ...queued.map((q) => ({
      at: q.at,
      source: "Email queue",
      message: `${q.template}: attempt ${q.attempts} failed (${q.error})`,
    })),
    ...assistant.map((a) => ({
      at: a.at as Date,
      source: "Assistant",
      message: `${a.errors} failed model call${a.errors === 1 ? "" : "s"} that day. Last: ${a.error}`,
    })),
  ];
  if (cron && !cron.ok) out.push({ at: new Date(cron.at), source: "Daily cron", message: cron.summary || "The last run failed." });
  return out.sort((a, b) => b.at.getTime() - a.at.getTime()).slice(0, limit);
}
