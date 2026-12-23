import { eq, sql } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createPgliteDb, type Db } from "@/lib/db/client";
import { migratePglite } from "@/lib/db/migrate";
import { applications, auditLog, clients, contacts, inquiries, orders, roles, settings, subscribers, users } from "@/lib/db/schema";

// Contacts end to end on in-memory Postgres (PGlite): the capture rules, CSV import, the one-time
// backfill and the admin actions with the real requireRole. Only the session and Next's request
// and cache APIs are stubbed.
const state = vi.hoisted(() => {
  process.env.ADMIN_EMAILS = "owner@example.com";
  return {
    session: null as null | { user: { id: string; email: string; name: string; twoFactorEnabled: boolean }; session: { createdAt: Date } },
    // Klaviyo: what each write queued or pushed (no network), and whether sync is "on".
    queued: [] as { email: string; type: string; hold?: boolean }[],
    pushed: [] as { email: string; hold?: boolean }[],
    klaviyoOn: false,
  };
});

class RedirectError extends Error {
  constructor(public url: string) {
    super(`REDIRECT ${url}`);
  }
}
class NotFoundError extends Error {}

vi.mock("next/headers", () => ({ headers: async () => new Headers({ "user-agent": "vitest" }) }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new RedirectError(url);
  },
  notFound: () => {
    throw new NotFoundError("NOT_FOUND");
  },
}));
vi.mock("next/cache", () => ({ revalidatePath: () => undefined, revalidateTag: () => undefined, updateTag: () => undefined, unstable_cache: (fn: () => unknown) => fn }));
vi.mock("@/modules/contacts/klaviyo", async (orig) => {
  const real = await orig<typeof import("@/modules/contacts/klaviyo")>();
  return {
    ...real,
    klaviyoConfig: () => ({ enabled: state.klaviyoOn, siteId: "UqbF6Z" }),
    // Recorded as passed, hold flag included: the callers must already have left held contacts out.
    queueKlaviyoSync: (list: { email: string; type: string; hold?: boolean }[]) => void state.queued.push(...list.map((c) => ({ email: c.email, type: c.type, hold: c.hold }))),
    pushKlaviyoProfiles: async (list: { email: string; hold?: boolean }[]) => {
      state.pushed.push(...list.map((c) => ({ email: c.email, hold: c.hold })));
      return { ok: list.length, failed: 0 };
    },
  };
});
vi.mock("@/lib/auth", () => ({ getAuth: () => ({ api: { getSession: async () => state.session } }) }));

const { setDb } = await import("@/lib/db");
const { upsertContact, importContacts, backfillContacts, countExisting, CONTACTS_BACKFILL_MARKER } = await import("@/modules/contacts/store");
const { storeApplication } = await import("@/modules/recruitment/applications");
const { storeContact } = await import("@/modules/inquiries/store");
const actions = await import("@/modules/contacts/admin-actions");
const { contactActivity } = await import("@/modules/contacts/admin");
const { GET: exportRoute } = await import("@/app/api/admin/contacts.csv/route");

let db: Db;
let ownerId: string;
let strangerId: string;
const IDLE = { status: "idle" } as const;
const OWNERS = ["owner@example.com"];

const get = async (email: string) => (await db.select().from(contacts).where(eq(contacts.email, email)))[0];
const asOwner = () => (state.session = { user: { id: ownerId, email: "owner@example.com", name: "Owner", twoFactorEnabled: true }, session: { createdAt: new Date() } });
function form(fields: Record<string, string>) {
  const fd = new FormData();
  for (const [k, v] of Object.entries(fields)) fd.append(k, v);
  return fd;
}

beforeAll(async () => {
  const pg = createPgliteDb();
  await migratePglite(pg.client);
  db = pg.db;
  setDb(db);
  const [owner] = await db.insert(users).values({ name: "Owner", email: "owner@example.com", twoFactorEnabled: true }).returning();
  const [stranger] = await db.insert(users).values({ name: "Stranger", email: "stranger@example.com" }).returning();
  ownerId = owner.id;
  strangerId = stranger.id;
  await db.insert(roles).values({ userId: ownerId, role: "admin" });
});

beforeEach(() => {
  state.session = null;
});

describe("upsertContact", () => {
  it("creates one lowercased row, then only moves the type up", async () => {
    const t0 = new Date("2026-01-01T00:00:00Z");
    expect(await upsertContact(db, { email: " Ana@Example.COM ", name: "", type: "general", source: "contact" }, { adminEmails: OWNERS, now: t0 })).toBe("created");
    let c = await get("ana@example.com");
    expect(c).toMatchObject({ type: "general", source: "contact", name: "", typeLockedByOwner: false });

    await upsertContact(db, { email: "ana@example.com", name: "Ana Lopez", phone: "+1 555", type: "applicant", source: "application" }, { adminEmails: OWNERS, now: new Date("2026-02-01T00:00:00Z") });
    c = await get("ana@example.com");
    expect(c).toMatchObject({ type: "applicant", name: "Ana Lopez", phone: "+1 555", source: "contact" });
    expect(c.lastSeenAt.toISOString()).toBe("2026-02-01T00:00:00.000Z");

    await upsertContact(db, { email: "ana@example.com", name: "Someone Else", phone: "999", type: "client", source: "payment" }, { adminEmails: OWNERS, now: new Date("2026-03-01T00:00:00Z") });
    c = await get("ana@example.com");
    expect(c).toMatchObject({ type: "client", name: "Ana Lopez", phone: "+1 555", source: "contact" });

    // A client who later writes in for support stays a client.
    expect(await upsertContact(db, { email: "ana@example.com", type: "general", source: "contact" }, { adminEmails: OWNERS, now: new Date("2026-04-01T00:00:00Z") })).toBe("updated");
    c = await get("ana@example.com");
    expect(c.type).toBe("client");
    expect(c.lastSeenAt.toISOString()).toBe("2026-04-01T00:00:00.000Z");
    expect(c.createdAt.toISOString()).toBe(t0.toISOString());
  });

  it("never changes a type the owner set by hand", async () => {
    await upsertContact(db, { email: "locked@example.com", type: "general", source: "contact" }, { adminEmails: OWNERS });
    await db.update(contacts).set({ typeLockedByOwner: true }).where(eq(contacts.email, "locked@example.com"));
    await upsertContact(db, { email: "locked@example.com", type: "client", source: "payment" }, { adminEmails: OWNERS });
    expect((await get("locked@example.com")).type).toBe("general");
  });

  it("skips the owner's admin addresses and invalid emails", async () => {
    expect(await upsertContact(db, { email: "Owner@Example.com", type: "client", source: "manual" })).toBe("skipped");
    expect(await upsertContact(db, { email: "not an email", type: "general", source: "contact" })).toBe("skipped");
    expect(await get("owner@example.com")).toBeUndefined();
  });

  it("never throws, and logs no address when the write fails", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const broken = { insert: () => ({ values: () => ({ onConflictDoUpdate: () => ({ returning: async () => Promise.reject(new Error("boom secret@example.com")) }) }) }) } as unknown as Db;
    await expect(upsertContact(broken, { email: "secret@example.com", type: "general", source: "contact" }, { adminEmails: [] })).resolves.toBe("skipped");
    expect(spy).toHaveBeenCalledTimes(1);
    expect(String(spy.mock.calls[0][0])).not.toContain("secret@example.com");
    spy.mockRestore();
  });
});

describe("automatic capture", () => {
  it("saves applicants and support messages from the public forms", async () => {
    await storeApplication(db, { jobId: null, jobTitle: "General application", formId: null, name: "Rafi Karim", email: "Rafi@Example.com", answers: [], files: [] });
    expect(await get("rafi@example.com")).toMatchObject({ type: "applicant", source: "application", name: "Rafi Karim" });

    const route = { slug: "support", type: "support" } as never;
    await storeContact(db, { route, name: "Sam", email: "sam@example.com", message: "Help", extras: {}, consent: "on" } as never, "IN-TEST0001");
    expect(await get("sam@example.com")).toMatchObject({ type: "general", source: "contact" });
    const [row] = await db.select().from(inquiries).where(eq(inquiries.email, "sam@example.com"));
    expect(row.ref).toBe("IN-TEST0001");
  });
});

describe("importContacts", () => {
  it("adds new rows, fills blanks on known ones and counts what it did", async () => {
    await upsertContact(db, { email: "known@example.com", name: "", type: "general", source: "contact" }, { adminEmails: OWNERS });
    await upsertContact(db, { email: "full@example.com", name: "Full Name", phone: "1", type: "client", source: "payment" }, { adminEmails: OWNERS });
    const before = await get("known@example.com");
    const res = await importContacts(
      db,
      [
        { email: "new1@example.com", name: "New One", phone: "", type: "applicant" },
        { email: "KNOWN@example.com", name: "Known Now", phone: "", type: "applicant" },
        { email: "full@example.com", name: "Other", phone: "2", type: "general" },
        { email: "owner@example.com", name: "Me", phone: "", type: "client" },
        { email: "bad", name: "", phone: "", type: "general" },
      ],
      { adminEmails: OWNERS },
    );
    expect(res).toEqual({ created: 1, updated: 1, unchanged: 1, skipped: 2 });
    expect(await get("new1@example.com")).toMatchObject({ type: "applicant", source: "import", name: "New One" });
    const known = await get("known@example.com");
    expect(known).toMatchObject({ name: "Known Now", type: "applicant", source: "contact" });
    // An import is not contact: last seen stays.
    expect(known.lastSeenAt.toISOString()).toBe(before.lastSeenAt.toISOString());
    expect(await get("full@example.com")).toMatchObject({ name: "Full Name", phone: "1", type: "client" });
    expect(await countExisting(db, ["new1@example.com", "nobody@example.com"])).toBe(1);
  });
});

describe("backfillContacts", () => {
  it("fills the list once from the existing tables, without the owner", async () => {
    const old = new Date("2025-06-01T00:00:00Z");
    await db.insert(clients).values([
      { name: "Client Co", email: "Billing@Client.com", phone: "+880 1", createdAt: old },
      { name: "Me", email: "owner@example.com" },
    ]);
    await db.insert(applications).values({ ref: "AP-BF000001", name: "Applicant A", email: "applicant@example.com", createdAt: old });
    await db.insert(inquiries).values([
      { ref: "IN-BF000001", type: "project", name: "Brief Person", email: "brief@example.com", createdAt: old },
      { ref: "IN-BF000002", type: "project", source: "assistant", name: "Bot Lead", email: "lead@example.com" },
      // The client wrote in before they were a client.
      { ref: "IN-BF000003", type: "support", name: "", email: "billing@client.com", createdAt: new Date("2025-01-01T00:00:00Z") },
    ]);
    await db.insert(orders).values({ ref: "OR-BF000001", name: "Buyer", phone: "017", phoneDigits: "017", email: "buyer@example.com", currency: "BDT", subtotal: 100, total: 100 });
    await db.insert(subscribers).values([
      { email: "reader@example.com", emailHash: "h1", source: "footer", status: "confirmed" },
      { email: "pending@example.com", emailHash: "h2", source: "footer", status: "pending" },
    ]);

    const first = await backfillContacts(db, { adminEmails: OWNERS });
    expect(first.status).toBe("done");
    expect(await get("billing@client.com")).toMatchObject({ type: "client", name: "Client Co", phone: "+880 1", source: "contact" });
    expect((await get("billing@client.com")).createdAt.toISOString()).toBe("2025-01-01T00:00:00.000Z");
    expect(await get("applicant@example.com")).toMatchObject({ type: "applicant", source: "application" });
    expect(await get("brief@example.com")).toMatchObject({ type: "general", source: "inquiry" });
    expect(await get("lead@example.com")).toMatchObject({ type: "general", source: "assistant" });
    expect(await get("buyer@example.com")).toMatchObject({ type: "general", source: "order", phone: "017" });
    expect(await get("reader@example.com")).toMatchObject({ type: "general", source: "newsletter" });
    expect(await get("pending@example.com")).toBeUndefined();
    expect(await get("owner@example.com")).toBeUndefined();

    const [mark] = await db.select().from(settings).where(eq(settings.key, CONTACTS_BACKFILL_MARKER));
    expect(mark).toBeTruthy();
    const total = async () => Number((await db.select({ n: sql<number>`count(*)` }).from(contacts))[0].n);
    const n = await total();
    expect(await backfillContacts(db, { adminEmails: OWNERS })).toEqual({ status: "done-before" });
    // Forced again it is still a no-op on the data.
    await backfillContacts(db, { adminEmails: OWNERS, force: true });
    expect(await total()).toBe(n);
    expect(await get("billing@client.com")).toMatchObject({ type: "client", name: "Client Co" });
  });
});

describe("admin actions", () => {
  it("refuse signed-out visitors and non-admins", async () => {
    await expect(actions.bulkContacts({ intent: "delete", ids: [crypto.randomUUID()] })).rejects.toBeInstanceOf(RedirectError);
    state.session = { user: { id: strangerId, email: "stranger@example.com", name: "", twoFactorEnabled: true }, session: { createdAt: new Date() } };
    await expect(actions.exportSelectedContacts([crypto.randomUUID()])).rejects.toBeInstanceOf(NotFoundError);
    await expect(exportRoute(new Request("http://localhost/api/admin/contacts.csv"))).rejects.toBeInstanceOf(NotFoundError);
  });

  it("edit locks the type, and the audit holds no address or name", async () => {
    asOwner();
    await upsertContact(db, { email: "edit@example.com", name: "Edit Me", type: "general", source: "contact" }, { adminEmails: OWNERS });
    const c = await get("edit@example.com");
    const bad = await actions.updateContact(IDLE, form({ id: c.id, name: "x".repeat(200), phone: "", type: "client", notes: "" }));
    expect(bad).toMatchObject({ status: "error", fieldErrors: { name: expect.any(String) } });
    const res = await actions.updateContact(IDLE, form({ id: c.id, name: "Edited", phone: "123", type: "client", notes: "Met at a fair" }));
    expect(res.status).toBe("ok");
    expect(await get("edit@example.com")).toMatchObject({ name: "Edited", phone: "123", type: "client", notes: "Met at a fair", typeLockedByOwner: true });
    // Automatic capture no longer moves it.
    await upsertContact(db, { email: "edit@example.com", type: "applicant", source: "application" }, { adminEmails: OWNERS });
    expect((await get("edit@example.com")).type).toBe("client");
    const [log] = await db.select().from(auditLog).where(eq(auditLog.action, "contact.update"));
    expect(JSON.stringify(log.diff)).not.toMatch(/edit@example\.com|Edited|Met at a fair/);
    expect(log.diff).toMatchObject({ fields: expect.arrayContaining(["name", "type"]) });
  });

  it("bulk-sets a type, exports the selection and deletes", async () => {
    asOwner();
    for (const e of ["b1@example.com", "b2@example.com"]) await upsertContact(db, { email: e, name: e === "b1@example.com" ? "Bee One" : "", type: "general", source: "contact" }, { adminEmails: OWNERS });
    const ids = [(await get("b1@example.com")).id, (await get("b2@example.com")).id];
    expect(await actions.bulkContacts({ intent: "type", ids, type: "applicant" })).toMatchObject({ ok: true });
    expect((await get("b2@example.com")).typeLockedByOwner).toBe(true);
    expect(await actions.bulkContacts({ intent: "type", ids, type: "boss" })).toMatchObject({ ok: false });

    const out = await actions.exportSelectedContacts(ids);
    expect(out.ok).toBe(true);
    if (!out.ok) return;
    expect(out.count).toBe(2);
    expect(out.csv).toContain('"b1@example.com","Bee","One","Bee One","","Applicant","contact"');

    const route = await exportRoute(new Request("http://localhost/api/admin/contacts.csv?type=applicant"));
    const body = await route.text();
    expect(route.headers.get("content-type")).toContain("text/csv");
    expect(body).toContain("b2@example.com");
    expect(body).not.toContain("sam@example.com");

    expect(await actions.bulkContacts({ intent: "delete", ids })).toMatchObject({ ok: true, message: "Deleted 2 contacts." });
    expect(await get("b1@example.com")).toBeUndefined();
    const logs = await db.select().from(auditLog).where(sql`${auditLog.action} like 'contact.%'`);
    expect(JSON.stringify(logs.map((l) => l.diff))).not.toMatch(/@example\.com/);
  });

  it("imports in parts and previews existing rows", async () => {
    asOwner();
    expect(await actions.previewContactImport(["rafi@example.com", "fresh@example.com", "junk"])).toEqual({ ok: true, existing: 1 });
    const res = await actions.importContactRows({ rows: [{ email: "fresh@example.com", name: "Fresh", phone: "", type: "client" }], part: 1, parts: 1 });
    expect(res).toEqual({ ok: true, result: { created: 1, updated: 0, unchanged: 0, skipped: 0 } });
    expect(await actions.importContactRows({ rows: [], part: 1, parts: 1 })).toMatchObject({ ok: false });
  });

  it("lists a contact's activity across the site by email", async () => {
    const items = await contactActivity(db, "billing@client.com");
    expect(items.map((i) => i.kind).sort()).toEqual(["Client", "Inquiry"]);
    expect(items.find((i) => i.kind === "Client")?.href).toMatch(/^\/admin\/clients\//);
  });

  it("deletes one contact from its page", async () => {
    asOwner();
    const c = await get("fresh@example.com");
    await expect(actions.deleteContact(c.id)).rejects.toMatchObject({ url: "/admin/contacts?deleted=1" });
    expect(await get("fresh@example.com")).toBeUndefined();
    expect(await actions.deleteContact(c.id)).toMatchObject({ status: "error" });
  });
});

describe("Klaviyo sync hooks", () => {
  const queuedFor = (email: string) => state.queued.filter((q) => q.email === email).map((q) => q.type);

  it("queues a profile on capture, on an edit, on a bulk type change and on import", async () => {
    asOwner();
    state.queued = [];
    await upsertContact(db, { email: "k1@example.com", name: "Kay One", type: "applicant", source: "application" }, { adminEmails: OWNERS });
    expect(queuedFor("k1@example.com")).toEqual(["applicant"]);
    // Skipped writes queue nothing.
    await upsertContact(db, { email: "owner@example.com", type: "client", source: "manual" }, { adminEmails: OWNERS });
    await upsertContact(db, { email: "nope", type: "client", source: "manual" }, { adminEmails: OWNERS });
    expect(state.queued.map((q) => q.email)).toEqual(["k1@example.com"]);

    const k1 = await get("k1@example.com");
    await actions.updateContact(IDLE, form({ id: k1.id, name: "Kay One", phone: "", type: "client", notes: "" }));
    expect(queuedFor("k1@example.com")).toEqual(["applicant", "client"]);
    // A notes-only edit doesn't touch the profile.
    await actions.updateContact(IDLE, form({ id: k1.id, name: "Kay One", phone: "", type: "client", notes: "Only notes" }));
    expect(queuedFor("k1@example.com")).toHaveLength(2);

    await actions.bulkContacts({ intent: "type", ids: [k1.id], type: "general" });
    expect(queuedFor("k1@example.com")).toEqual(["applicant", "client", "general"]);

    await actions.importContactRows({ rows: [{ email: "k2@example.com", name: "", phone: "", type: "client" }, { email: "k1@example.com", name: "", phone: "", type: "applicant" }], part: 1, parts: 1 });
    // k1 is locked by the owner and already named: unchanged, so not queued again.
    expect(queuedFor("k2@example.com")).toEqual(["client"]);
    expect(queuedFor("k1@example.com")).toHaveLength(3);
  });

  it("Sync all pushes every contact in steps, and is refused while sync is off", async () => {
    asOwner();
    expect(await actions.syncKlaviyoBatch({ after: null, done: 0 })).toMatchObject({ ok: false });
    expect(await actions.syncKlaviyoBatch({ after: "x", done: 0 })).toMatchObject({ ok: false });
    for (let i = 0; i < 31; i++) await db.insert(contacts).values({ email: `bulk${i}@example.com`, type: "general", source: "import" }).onConflictDoNothing();
    const total = (await db.select().from(contacts)).length;
    state.klaviyoOn = true;
    state.pushed = [];
    let after: string | null = null;
    let done = 0;
    let steps = 0;
    do {
      const res = await actions.syncKlaviyoBatch({ after, done });
      if (!res.ok) throw new Error(res.message);
      expect(res.total).toBe(total);
      ({ after, done } = res);
      steps++;
    } while (after);
    state.klaviyoOn = false;
    expect(done).toBe(total);
    expect(steps).toBe(Math.ceil(total / 30) + (total % 30 === 0 ? 1 : 0));
    expect(new Set(state.pushed.map((p) => p.email)).size).toBe(total);
    const logs = await db.select().from(auditLog).where(eq(auditLog.action, "contact.klaviyo_sync"));
    expect(logs.length).toBeGreaterThan(0);
    expect(JSON.stringify(logs.map((l) => l.diff))).not.toMatch(/@/);
  });
});

describe("Klaviyo hold (Admin only)", () => {
  const queuedEmails = () => state.queued.map((q) => q.email);
  const idOf = async (email: string) => (await get(email)).id;

  it("import with the option holds only the new rows, and queues none of them", async () => {
    asOwner();
    await upsertContact(db, { email: "h-known@example.com", type: "general", source: "contact" }, { adminEmails: OWNERS });
    await upsertContact(db, { email: "h-held@example.com", type: "general", source: "contact" }, { adminEmails: OWNERS });
    await db.update(contacts).set({ klaviyoHold: true }).where(eq(contacts.email, "h-held@example.com"));
    state.queued = [];
    const res = await actions.importContactRows({
      rows: [
        { email: "h-new@example.com", name: "New Held", phone: "", type: "general" },
        // Known and syncing: gets a name, keeps syncing, is queued as before.
        { email: "h-known@example.com", name: "Known Person", phone: "", type: "applicant" },
        // Known and held: stays held, never queued.
        { email: "h-held@example.com", name: "Held Person", phone: "", type: "client" },
      ],
      part: 1,
      parts: 1,
      hold: true,
    });
    expect(res).toEqual({ ok: true, result: { created: 1, updated: 2, unchanged: 0, skipped: 0 } });
    expect(await get("h-new@example.com")).toMatchObject({ klaviyoHold: true, type: "general", source: "import" });
    expect(await get("h-known@example.com")).toMatchObject({ klaviyoHold: false, type: "applicant", name: "Known Person" });
    expect(await get("h-held@example.com")).toMatchObject({ klaviyoHold: true, type: "client", name: "Held Person" });
    expect(queuedEmails()).toEqual(["h-known@example.com"]);

    // Without the option (the default), new rows sync.
    const plain = await actions.importContactRows({ rows: [{ email: "h-plain@example.com", name: "", phone: "", type: "general" }], part: 1, parts: 1 });
    expect(plain).toMatchObject({ ok: true });
    expect((await get("h-plain@example.com")).klaviyoHold).toBe(false);
    expect(queuedEmails()).toContain("h-plain@example.com");
    const [log] = (await db.select().from(auditLog).where(eq(auditLog.action, "contact.import"))).filter((l) => (l.diff as { hold?: boolean }).hold === true);
    expect(log).toBeTruthy();
  });

  it("capture never changes the hold: a held contact stays held and unqueued, a new one syncs", async () => {
    state.queued = [];
    await upsertContact(db, { email: "h-new@example.com", name: "", phone: "+1 555", type: "applicant", source: "application" }, { adminEmails: OWNERS });
    expect(await get("h-new@example.com")).toMatchObject({ klaviyoHold: true, type: "applicant", phone: "+1 555" });
    expect(queuedEmails()).not.toContain("h-new@example.com");

    expect(await upsertContact(db, { email: "h-fresh@example.com", type: "general", source: "contact" }, { adminEmails: OWNERS })).toBe("created");
    expect((await get("h-fresh@example.com")).klaviyoHold).toBe(false);
    expect(queuedEmails()).toEqual(["h-fresh@example.com"]);
  });

  it("edits and bulk type changes never queue a held contact", async () => {
    asOwner();
    state.queued = [];
    const id = await idOf("h-new@example.com");
    await actions.updateContact(IDLE, form({ id, name: "Renamed", phone: "", type: "client", notes: "", klaviyoHold: "on" }));
    expect(await get("h-new@example.com")).toMatchObject({ name: "Renamed", type: "client", klaviyoHold: true });
    await actions.bulkContacts({ intent: "type", ids: [id, await idOf("h-fresh@example.com")], type: "applicant" });
    expect(queuedEmails()).toEqual(["h-fresh@example.com"]);
    expect(state.queued.every((q) => !q.hold)).toBe(true);
  });

  it("the edit switch: off sends the contact now, on keeps it out", async () => {
    asOwner();
    state.queued = [];
    const id = await idOf("h-new@example.com");
    // Unchecked switch submits nothing: the hold comes off and the contact syncs.
    expect(await actions.updateContact(IDLE, form({ id, name: "Renamed", phone: "", type: "applicant", notes: "" }))).toMatchObject({ status: "ok" });
    expect((await get("h-new@example.com")).klaviyoHold).toBe(false);
    expect(queuedEmails()).toEqual(["h-new@example.com"]);
    const on = await actions.updateContact(IDLE, form({ id, name: "Renamed", phone: "", type: "applicant", notes: "", klaviyoHold: "on" }));
    expect(on).toMatchObject({ status: "ok", message: "Saved. Kept out of Klaviyo, in Admin only." });
    expect((await get("h-new@example.com")).klaviyoHold).toBe(true);
    expect(queuedEmails()).toEqual(["h-new@example.com"]);
  });

  it("bulk keep sets the hold and queues nothing; bulk send clears it and queues them", async () => {
    asOwner();
    state.queued = [];
    const ids = [await idOf("h-fresh@example.com"), await idOf("h-plain@example.com")];
    const kept = await actions.bulkContacts({ intent: "hold", ids });
    expect(kept).toMatchObject({ ok: true, message: expect.stringMatching(/^Kept 2 contacts out of Klaviyo\./) });
    expect((await get("h-fresh@example.com")).klaviyoHold).toBe(true);
    expect((await get("h-plain@example.com")).klaviyoHold).toBe(true);
    expect(state.queued).toEqual([]);

    const sent = await actions.bulkContacts({ intent: "send", ids: [...ids, await idOf("h-known@example.com")] });
    expect(sent).toMatchObject({ ok: true });
    expect((await get("h-fresh@example.com")).klaviyoHold).toBe(false);
    expect((await get("h-plain@example.com")).klaviyoHold).toBe(false);
    expect(queuedEmails().sort()).toEqual(["h-fresh@example.com", "h-known@example.com", "h-plain@example.com"]);
    expect(state.queued.every((q) => !q.hold)).toBe(true);

    const logs = await db.select().from(auditLog).where(sql`${auditLog.action} in ('contact.klaviyo_hold', 'contact.klaviyo_send')`);
    expect(logs.map((l) => l.action).sort()).toEqual(["contact.klaviyo_hold", "contact.klaviyo_send"]);
    expect(JSON.stringify(logs.map((l) => l.diff))).not.toMatch(/@/);
  });

  it("bulk send and keep respect the 500 limit", async () => {
    asOwner();
    const many = Array.from({ length: 501 }, () => crypto.randomUUID());
    expect(await actions.bulkContacts({ intent: "send", ids: many })).toMatchObject({ ok: false });
    expect(await actions.bulkContacts({ intent: "hold", ids: many })).toMatchObject({ ok: false });
    expect(await actions.bulkContacts({ intent: "hold", ids: [] })).toMatchObject({ ok: false });
  });

  it("Sync all skips held contacts, and its total counts only the rest", async () => {
    asOwner();
    const heldEmails = ["h-new@example.com", "h-held@example.com"];
    for (const e of heldEmails) expect((await get(e)).klaviyoHold).toBe(true);
    const all = await db.select({ email: contacts.email, hold: contacts.klaviyoHold }).from(contacts);
    const syncing = all.filter((c) => !c.hold).length;
    state.klaviyoOn = true;
    state.pushed = [];
    let after: string | null = null;
    let done = 0;
    do {
      const res = await actions.syncKlaviyoBatch({ after, done });
      if (!res.ok) throw new Error(res.message);
      expect(res.total).toBe(syncing);
      ({ after, done } = res);
    } while (after);
    state.klaviyoOn = false;
    expect(done).toBe(syncing);
    expect(state.pushed).toHaveLength(syncing);
    expect(state.pushed.some((p) => heldEmails.includes(p.email) || p.hold)).toBe(false);
  });

  it("the list filters and the export carry the hold", async () => {
    const { adminListContacts, adminCountKlaviyo } = await import("@/modules/contacts/admin");
    const held = await adminListContacts(db, { klaviyo: "hold" });
    expect(held.map((r) => r.email).sort()).toEqual(["h-held@example.com", "h-new@example.com"]);
    expect(held.every((r) => r.klaviyoHold)).toBe(true);
    const counts = await adminCountKlaviyo(db, { q: "h-" });
    expect(counts.hold).toBe(2);
    asOwner();
    const route = await exportRoute(new Request("http://localhost/api/admin/contacts.csv?klaviyo=hold"));
    const body = await route.text();
    expect(body.split("\r\n")[0]).toContain('"Klaviyo"');
    expect(body).toContain('"h-held@example.com"');
    expect(body).toContain('"Admin only"');
    expect(body).not.toContain('"h-fresh@example.com"');
  });
});
